# HealthScan Technology Stack & Architecture

This document provides a comprehensive overview of the technology stack used in the HealthScan project and explains how the various components interact with each other to form the complete system.

## 🛠️ Technology Stack

### 🖥️ Frontend
*   **Framework:** Next.js 15 (React 19)
*   **Language:** TypeScript
*   **Styling:** Tailwind CSS v4
*   **Charts:** Recharts
*   **HTTP Client:** Axios

### ⚙️ Backend
*   **Runtime:** Node.js
*   **Framework:** Express.js
*   **Database:** MongoDB with Mongoose
*   **Authentication:** JWT (JSON Web Tokens) + Bcrypt for password hashing
*   **File Uploads:** Multer
*   **Text-to-Speech (TTS):** `google-tts-api`
*   **Email:** Nodemailer

### 🔬 OCR Microservice
*   **Framework:** Flask (Python)
*   **Cloud OCR:** Google Gemini 1.5 Flash (optional)
*   **Local OCR:** Pytesseract
*   **Image Processing:** Pillow (PIL)
*   **PDF Parsing:** `pdfplumber`, `pdf2image`

### 🧠 AI / Inference Engine
*   **Runtime:** Ollama (Local AI)
*   **Model:** Llama 3.2 (3B)
*   **Cloud Inference API:** Groq (for sub-second response times using `llama-3.1-8b-instant`)

---

## 🏗️ System Architecture & Data Flow

The components are connected in a centralized hub-and-spoke model where the **Node.js/Express Backend API** acts as the central orchestrator.

Here is how the system components communicate with each other:

### 1. Patient Browser ↔ Backend API
*   The **Next.js Frontend (running on port 3000)** is the client-facing application.
*   It communicates directly with the **Backend API (running on port 5010)** via HTTP requests using Axios.
*   The frontend sends user authentication requests, report uploads (via `multipart/form-data`), and polls the backend for the status of AI analysis.

### 2. Backend API ↔ MongoDB
*   The **Express Backend** connects directly to **MongoDB (port 27017)** using Mongoose.
*   It stores and retrieves user profiles, report metadata, extracted biomarkers, AI-generated summaries, and authentication credentials.

### 3. Backend API ↔ OCR Microservice
*   When a user uploads a medical report PDF or Image, the Express backend temporarily saves it and then forwards it via an internal HTTP request to the **Python/Flask OCR Microservice (running on port 5001)**.
*   The Python service processes the file using either **Gemini 1.5 Flash**, **Tesseract OCR**, or **pdfplumber**, extracts the raw medical text, and returns this text back to the Node.js backend.

### 4. Backend API ↔ AI / Inference Engine
*   Once the backend receives the extracted text from the OCR service, it constructs prompts and sends them to the local **Ollama instance (running on port 11434)** running the `Llama 3.2` model (or to Groq Cloud API if configured).
*   The AI engine is responsible for:
    *   Extracting structured biomarkers from the raw OCR text.
    *   Generating the clinical summary and empathetic voice scripts.
    *   Answering "Ask AI" queries from the frontend by using the patient's existing DB data as context.
*   The response from Ollama is sent back to the backend, which then saves it to MongoDB and returns it to the Next.js frontend.

### 5. Backend API ↔ TTS Service (google-tts-api)
*   For the voice summary feature, after Ollama generates the empathy rewrite script, the backend calls the `google-tts-api` directly from Node.js.
*   This converts the text script into an MP3 audio file, which the backend then serves to the frontend's audio player.

### Visual Architecture Flow

```mermaid
graph TD
    UI[Next.js Frontend :3000] <-->|HTTP / Axios| API[Node.js Backend :5010]
    
    API <-->|Mongoose| DB[(MongoDB)]
    
    API -->|Send PDF/Image| OCR[Python OCR Service :5001]
    OCR -->|Return Extracted Text| API
    
    API -->|Send Text / Prompt| AI[Ollama / Llama 3.2 :11434]
    AI -->|Return Summary & Biomarkers| API
    
    API -->|Send Voice Script| TTS[Google TTS Node API]
    TTS -->|Return MP3 Audio| API
```

---

## 🎯 Ensuring Accuracy

To ensure the highest level of reliability in a medical context, HealthScan utilizes a multi-layered, fail-safe architecture rather than relying on a single point of failure.

### 1. OCR Accuracy (Data Extraction)
The system uses a **4-Tier Hybrid OCR Pipeline** to maximize text extraction accuracy:
*   **Tier 1 (Cloud Precision):** Uses **Google Gemini 1.5 Flash** for highly complex, handwritten, or poorly scanned documents because multimodal LLMs have state-of-the-art vision accuracy.
*   **Tier 2 (Local Image Processing):** For local processing, it doesn't just run raw Tesseract. It uses **Pillow (PIL)** to pre-process images first (converting to grayscale, boosting contrast, and sharpening text), which drastically improves Tesseract's accuracy.
*   **Tier 3 & 4 (Native Text):** For digitally generated PDFs (like those downloaded directly from a lab), it skips OCR entirely and uses **pdfplumber** and **pdf-parse** to perfectly extract the native embedded text with 100% accuracy.

### 2. AI Extraction Accuracy (Data Structuring)
To prevent the common issue of AI "hallucinations" (making things up), HealthScan employs strict **Anti-Hallucination Guardrails**:
*   **Strict Grounding:** The Llama 3.2 prompt engineering explicitly restricts the AI to *only* extract biomarkers present in the OCR text. It is programmed with "non-diagnostic safeguards"—meaning it doesn't try to diagnose a disease, it only structures the data and compares it against standard normal ranges.
*   **Single-Pass Processing:** By extracting biomarkers and summarizing in a single API call, the system reduces the risk of context loss or data mutation that happens when chaining multiple AI calls together.

### 3. Voice & Analytics Accuracy (Data Output)
The system employs a **Biomarker-First Generation Model** to ensure perfectly precise outputs:
*   Instead of having the AI read the messy raw OCR text aloud, the system first structures the data and saves it to MongoDB.
*   The TTS (Text-to-Speech) script and the Analytics Charts are generated *strictly from the validated MongoDB records*. This ensures that if a patient listens to the audio, the data points (like "Hemoglobin 10.5 g/dL") are precisely what was extracted and verified.
*   **Inference Accuracy:** For cloud-based inference (like Groq's llama-3.1-8b-instant), the system uses prompt engineering to ensure the AI remains grounded in the provided medical text, preventing hallucinations.
