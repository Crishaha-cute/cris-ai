from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from dotenv import load_dotenv
from google import genai
from sentence_transformers import SentenceTransformer
import faiss
import pickle
import os
import numpy as np


# =========================
# PATHS
# =========================

BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BASE_DIR / ".env")


# =========================
# APP
# =========================

app = FastAPI()


# =========================
# CORS
# =========================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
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
    str(BASE_DIR / "vector_db" / "knowledge.index")
)


with open(
    BASE_DIR / "vector_db" / "chunks.pkl",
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

    question_embedding = embedding_model.encode(
        [question],
        normalize_embeddings=True
    )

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

    return FileResponse(BASE_DIR / "frontend" / "index.html")


@app.get("/health")
def health():

    return {
        "status": "ok"
    }


# =========================
# CHAT
# =========================

@app.post("/chat")
def chat(request: ChatRequest):

    results = retrieve_knowledge(
        request.message
    )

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


app.mount(
    "/",
    StaticFiles(directory=BASE_DIR / "frontend"),
    name="frontend"
)