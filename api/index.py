from pathlib import Path
from collections import Counter
import re

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from dotenv import load_dotenv
from google import genai
import pickle
import os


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
# KNOWLEDGE BASE
# =========================

with open(
    BASE_DIR / "vector_db" / "chunks.pkl",
    "rb"
) as f:

    chunks = pickle.load(f)


print(f"Loaded {len(chunks)} knowledge chunks!")

STOP_WORDS = {
    "a", "about", "am", "an", "and", "are", "as", "at", "be", "can",
    "do", "for", "from", "how", "i", "in", "is", "it", "me", "my",
    "of", "on", "or", "that", "the", "to", "what", "when", "where",
    "which", "who", "why", "with", "your", "you"
}


def tokenize(text):

    return [
        word for word in re.findall(r"[a-z0-9]+", text.lower())
        if word not in STOP_WORDS
    ]


CHUNK_TOKENS = [Counter(tokenize(chunk["text"])) for chunk in chunks]


# =========================
# REQUEST MODEL
# =========================

class ChatRequest(BaseModel):
    message: str


# =========================
# RETRIEVAL
# =========================

def retrieve_knowledge(question, top_k=3):

    question_tokens = Counter(tokenize(question))
    if not question_tokens:
        return []

    results = []

    for chunk, chunk_tokens in zip(chunks, CHUNK_TOKENS):

        overlap = sum(
            min(count, chunk_tokens[token])
            for token, count in question_tokens.items()
        )
        score = overlap / sum(question_tokens.values())

        results.append({
            "text": chunk["text"],
            "source": chunk["source"],
            "score": float(score)
        })

    return sorted(results, key=lambda result: result["score"], reverse=True)[:top_k]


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