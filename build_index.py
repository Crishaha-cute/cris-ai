from pathlib import Path
from sentence_transformers import SentenceTransformer
import faiss
import pickle


# =========================
# SETTINGS
# =========================

KNOWLEDGE_FOLDER = Path("knowledge")
VECTOR_DB_FOLDER = Path("vector_db")

CHUNK_SIZE = 500
CHUNK_OVERLAP = 100


# =========================
# LOAD EMBEDDING MODEL
# =========================

print("Loading embedding model...")

model = SentenceTransformer("all-MiniLM-L6-v2")

print("Embedding model loaded!")


# =========================
# SPLIT TEXT INTO CHUNKS
# =========================

def create_chunks(text, filename):

    words = text.split()

    chunks = []

    start = 0

    while start < len(words):

        end = start + CHUNK_SIZE

        chunk_words = words[start:end]

        chunk = " ".join(chunk_words)

        chunks.append({
            "text": chunk,
            "source": filename
        })

        start += CHUNK_SIZE - CHUNK_OVERLAP

    return chunks


# =========================
# LOAD KNOWLEDGE FILES
# =========================

print("\nReading knowledge files...")

all_chunks = []

for file in KNOWLEDGE_FOLDER.glob("*.txt"):

    print(f"Reading: {file.name}")

    text = file.read_text(encoding="utf-8")

    chunks = create_chunks(
        text,
        file.name
    )

    all_chunks.extend(chunks)


print(f"\nTotal chunks: {len(all_chunks)}")


# =========================
# CREATE EMBEDDINGS
# =========================

print("\nCreating embeddings...")

texts = [
    chunk["text"]
    for chunk in all_chunks
]

embeddings = model.encode(
    texts,
    normalize_embeddings=True
)

print("Embeddings created!")


# =========================
# CREATE FAISS INDEX
# =========================

dimension = embeddings.shape[1]

index = faiss.IndexFlatIP(dimension)

index.add(embeddings)


# =========================
# SAVE VECTOR DATABASE
# =========================

VECTOR_DB_FOLDER.mkdir(exist_ok=True)

faiss.write_index(
    index,
    str(VECTOR_DB_FOLDER / "knowledge.index")
)

with open(
    VECTOR_DB_FOLDER / "chunks.pkl",
    "wb"
) as f:

    pickle.dump(
        all_chunks,
        f
    )


print("\n================================")
print("RAG KNOWLEDGE BASE CREATED!")
print("================================")

print(f"Chunks indexed: {len(all_chunks)}")
print(f"Vector size: {dimension}")
print("Saved to: vector_db/")