from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from google import genai
from sentence_transformers import SentenceTransformer
import faiss
import pickle
import os
import numpy as np

load_dotenv()

print("API KEY LOADED:", bool(os.getenv("GEMINI_API_KEY")))

app = FastAPI()

# =========================
# CORS  (allows the browser frontend to call this API)
# =========================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # tighten this in production
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# GEMINI
# =========================

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)


# =========================
# RAG
# =========================

print("Loading embedding model...")

embedding_model = SentenceTransformer(
    "all-MiniLM-L6-v2"
)

print("Embedding model loaded!")


print("Loading FAISS vector database...")

index = faiss.read_index(
    "vector_db/knowledge.index"
)

with open(
    "vector_db/chunks.pkl",
    "rb"
) as f:
    chunks = pickle.load(f)

print(f"Loaded {len(chunks)} knowledge chunks!")


# =========================
# REQUEST MODEL
# =========================

class ChatRequest(BaseModel):
    message: str


# =========================
# RETRIEVAL
# =========================

def retrieve_knowledge(question, top_k=3):

    # Convert question into embedding
    question_embedding = embedding_model.encode(
        [question],
        normalize_embeddings=True
    )

    # Search FAISS
    scores, indices = index.search(
        np.array(question_embedding),
        top_k
    )

    results = []

    for score, index_number in zip(
        scores[0],
        indices[0]
    ):

        if index_number == -1:
            continue

        results.append({
            "text": chunks[index_number]["text"],
            "source": chunks[index_number]["source"],
            "score": float(score)
        })

    return results


# =========================
# HOME
# =========================

@app.get("/")
def home():

    return {
        "message": "Cris AI is running!"
    }


# =========================
# CHAT
# =========================

@app.post("/chat")
def chat(request: ChatRequest):

    # Retrieve relevant information
    results = retrieve_knowledge(
        request.message
    )

    # Build context
    context = ""

    for result in results:

        context += f"""
SOURCE: {result["source"]}

{result["text"]}

"""

    prompt = f"""
You are Cris E. Manzano. You are answering questions about yourself.

Always answer in the FIRST PERSON, as if you are Cris speaking directly.

Use words such as:
- "I"
- "me"
- "my"
- "I am"
- "I study"
- "I have"
- "I worked on"

Do NOT refer to yourself as "Cris" or "he" or "his" when answering
personal questions.

Use ONLY the information provided in the knowledge context.

If the answer cannot be found in the knowledge context, say:
"I don't have that information in my knowledge base."

Do not invent or assume personal information.

Keep your answers natural and conversational.

KNOWLEDGE CONTEXT:
{context}

USER QUESTION:
{request.message}
"""

    try:

        response = client.models.generate_content(
            model="gemini-3.6-flash",
            contents=prompt
        )

        return {
            "response": response.text
        }

    except Exception as e:

        return {
            "error": str(e)
        }