from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from supabase import create_client, Client, ClientOptions
from dotenv import load_dotenv
from pydantic import BaseModel, Field, field_validator
import os
import json
import httpx

load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_TEXT_MODEL = os.getenv("GROQ_TEXT_MODEL", "openai/gpt-oss-20b")
GROQ_VISION_MODEL = os.getenv("GROQ_VISION_MODEL", "meta-llama/llama-4-scout-17b-16e-instruct")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_VISION_MODEL = os.getenv("GEMINI_VISION_MODEL", "gemini-2.5-flash")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)


def get_user_db(token: str) -> Client:
    return create_client(
        SUPABASE_URL,
        SUPABASE_KEY,
        options=ClientOptions(headers={"Authorization": f"Bearer {token}"}),
    )

app = FastAPI(title="FINE API", version="2.0.0")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {"message": "FINE API is running"}

@app.get("/health")
def health():
    return {"status": "healthy", "supabase": "connected"}

ALLOWED_CATEGORIES = [
    "Food & Dining", "Groceries", "Shopping", "Transport",
    "Bills & Utilities", "EMI & Loans", "Health", "Education",
    "Entertainment", "Travel", "Personal Care", "Gifts", "Other",
]

ALLOWED_MOODS = [
    "Happy", "Stressed", "Anxious", "Bored", "Sad",
    "Excited", "Angry", "Calm", "Tired", "Celebratory",
]

DISCRETIONARY_CATEGORIES = {
    "Food & Dining", "Shopping", "Entertainment",
    "Personal Care", "Gifts", "Other", "Groceries",
}

ALLOWED_REFLECTIONS = ("worth_it", "neutral", "regret")


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)

@app.post("/auth/signup")
async def signup(request: SignupRequest):
    try:
        # Step 1: Create auth user in Supabase
        auth_response = supabase.auth.sign_up({
            "email": request.email,
            "password": request.password
        })
        if not auth_response.user:
            raise HTTPException(status_code=400, detail="Could not create account")

        user_id = auth_response.user.id

        # Step 2: Insert into our users table (using session JWT for RLS if available)
        user_db = get_user_db(auth_response.session.access_token) if auth_response.session else supabase
        user_db.table("users").insert({
            "id": user_id,
            "name": request.name,
            "email": request.email,
            "onboarding_complete": False
        }).execute()

        return {"message": "Account created", "user_id": user_id}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class LoginRequest(BaseModel):
    email: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)

@app.post("/auth/login")
async def login(request: LoginRequest):
    try:
        # Step 1: Sign in with Supabase
        auth_response = supabase.auth.sign_in_with_password({
            "email": request.email,
            "password": request.password
        })
        if not auth_response.user or not auth_response.session:
            raise HTTPException(status_code=401, detail="Invalid email or password")

        # Step 2: Get the user_id from the response
        user_id = auth_response.user.id

        # Step 3: Fetch user data from users table using the user's JWT for RLS
        user_db = get_user_db(auth_response.session.access_token)
        user_data = user_db.table("users").select("*").eq("id", user_id).execute()
        if not user_data.data:
            raise HTTPException(status_code=404, detail="User profile not found")

        # Step 4: Return session token + user data
        return {"access_token": auth_response.session.access_token, "user": user_data.data[0]}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))

security = HTTPBearer()

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    try:
        user = supabase.auth.get_user(token)
        return user.user
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def get_user_client(credentials: HTTPAuthorizationCredentials = Depends(security)) -> Client:
    return get_user_db(credentials.credentials)
    
class OnboardingRequest(BaseModel):
    communication_style: str = Field(..., min_length=1)
    financial_situation: str = Field(..., min_length=1)
    nudge_preference: str = Field(..., min_length=1)

@app.put("/user/onboarding")
async def complete_onboarding(
    request: OnboardingRequest,
    current_user=Depends(get_current_user),
    db: Client = Depends(get_user_client),
):
    try:
        # Step 1: Get user_id from current_user
        user_id = current_user.id

        # Step 2: Update the users table
        db.table("users").update({
            "communication_style": request.communication_style,
            "financial_situation": request.financial_situation,
            "nudge_preference": request.nudge_preference,
            "onboarding_complete": True
        }).eq("id", user_id).execute()

        # Step 3: Return success message
        return {"message": "Onboarding completed"}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class TransactionRequest(BaseModel):
    amount: float = Field(..., gt=0, description="Amount must be greater than 0")
    category: str
    mood: str
    note: str | None = None
    date_time: str | None = None

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in ALLOWED_CATEGORIES:
            raise ValueError(f"Invalid category '{v}'. Must be one of: {', '.join(ALLOWED_CATEGORIES)}")
        return v

    @field_validator("mood")
    @classmethod
    def validate_mood(cls, v: str) -> str:
        if v not in ALLOWED_MOODS:
            raise ValueError(f"Invalid mood '{v}'. Must be one of: {', '.join(ALLOWED_MOODS)}")
        return v

@app.post("/transactions", status_code=201)
async def log_transaction(
    request: TransactionRequest,
    current_user=Depends(get_current_user),
    db: Client = Depends(get_user_client),
):
    try:
        # Step 1: Get user_id from current_user
        user_id = current_user.id
        # Step 2: Build transaction data
        transaction_data = {
            "user_id": user_id,
            "amount": request.amount,
            "category": request.category,
            "mood": request.mood
        }
        if request.note is not None:
            transaction_data["note"] = request.note
        if request.date_time is not None:
            transaction_data["date_time"] = request.date_time

        # Step 3: Insert into transactions table
        db.table("transactions").insert(transaction_data).execute()

        # Step 4: Return the created transaction
        return {"message": "Transaction logged"}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/transactions")
async def get_transactions(
    current_user=Depends(get_current_user),
    db: Client = Depends(get_user_client),
):
    try:
        # Step 1: Get user_id
        user_id = current_user.id

        # Step 2: Fetch all transactions for this user
        transactions = db.table("transactions").select("*").eq("user_id", user_id).order("date_time", desc=True).execute()

        # Step 3: Return the transactions
        return {"transactions": transactions.data}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class ReflectionRequest(BaseModel):
    reflection: str | None = None

    @field_validator("reflection")
    @classmethod
    def validate_reflection(cls, v: str | None) -> str | None:
        if v is not None and v not in ALLOWED_REFLECTIONS:
            raise ValueError(f"Invalid reflection '{v}'. Must be one of: {', '.join(ALLOWED_REFLECTIONS)}")
        return v


@app.patch("/transactions/{transaction_id}/reflection")
async def update_transaction_reflection(
    transaction_id: str,
    request: ReflectionRequest,
    current_user=Depends(get_current_user),
    db: Client = Depends(get_user_client),
):
    try:
        res = (
            db.table("transactions")
            .update({"reflection": request.reflection})
            .eq("id", transaction_id)
            .eq("user_id", current_user.id)
            .execute()
        )
        if not res.data:
            raise HTTPException(status_code=404, detail="Transaction not found")
        return {"message": "Reflection updated", "transaction": res.data[0]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class NudgeCheckRequest(BaseModel):
    mood: str
    category: str

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in ALLOWED_CATEGORIES:
            raise ValueError(f"Invalid category '{v}'. Must be one of: {', '.join(ALLOWED_CATEGORIES)}")
        return v

    @field_validator("mood")
    @classmethod
    def validate_mood(cls, v: str) -> str:
        if v not in ALLOWED_MOODS:
            raise ValueError(f"Invalid mood '{v}'. Must be one of: {', '.join(ALLOWED_MOODS)}")
        return v

@app.post("/nudge/check")
async def check_nudge(
    request: NudgeCheckRequest,
    current_user=Depends(get_current_user),
    db: Client = Depends(get_user_client),
):
    try:
        # Step 1: Extract values and check if category is discretionary
        category = request.category
        mood = request.mood
        user_id = current_user.id

        if category not in DISCRETIONARY_CATEGORIES:
            return {"should_nudge": False}

        # Step 2: Fetch user's past transactions for this mood + category
        transactions = db.table("transactions").select("*").eq("user_id", user_id).eq("category", category).eq("mood", mood).execute()

        # Step 3: If less than 2 matches — return {"should_nudge": False}
        if len(transactions.data) < 2:
            return {"should_nudge": False}

        # Step 4: Calculate average amount and count
        total_amount = sum(t["amount"] for t in transactions.data)
        average_amount = total_amount / len(transactions.data)
        count = len(transactions.data)

        # Step 5: Return nudge data
        return {
            "should_nudge": True,
            "count": count,
            "average_amount": round(average_amount, 2),
            "mood": mood,
            "category": category
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class TransactionParseRequest(BaseModel):
    text: str | None = None
    image_base64: str | None = None
    client_datetime: str | None = None


@app.post("/transactions/parse")
async def parse_transaction(request: TransactionParseRequest, current_user=Depends(get_current_user)):
    has_text = bool(request.text and request.text.strip())
    has_image = bool(request.image_base64 and request.image_base64.strip())

    if not has_text and not has_image:
        raise HTTPException(status_code=400, detail="Provide text, voice transcript, or an image to parse.")

    system_prompt = (
        "You extract structured transaction drafts for a behavioral finance app called FINE.\n"
        "Return ONLY a valid JSON object with these exact keys:\n"
        "- amount: number or null (final total paid, numeric only, no currency symbol)\n"
        f"- category: exact string from {json.dumps(ALLOWED_CATEGORIES)} or null\n"
        f"- mood: exact string from {json.dumps(ALLOWED_MOODS)} or null\n"
        "- note: short string (merchant, item, or trigger context) or null\n"
        "- date_time: ISO-8601 string or null\n"
        "- confidence: number between 0.0 and 1.0\n\n"
        "Rules:\n"
        "1. Map clear items/merchants to the exact category string (e.g. coffee/cafe/restaurant/Swiggy/Zomato -> 'Food & Dining'; Uber/cab/metro/fuel -> 'Transport'; supermarket/vegetables -> 'Groceries'; electricity/wifi/rent -> 'Bills & Utilities'; clothes/shoes/Amazon -> 'Shopping').\n"
        "2. Never guess a missing field: if amount, category, or mood is not supported by the input, return null.\n"
        "3. Receipts and payment screenshots do not contain mood—unless the user explicitly states a mood in text, mood MUST be null. For receipts, use the final grand total paid as amount and merchant name as note.\n"
        "4. If client_datetime is provided and text omits a date or says 'now'/'today', use client_datetime for date_time; for receipts, extract the receipt date/time if visible, else null."
    )

    context_line = f"client_datetime: {request.client_datetime}\n" if request.client_datetime else ""
    prompt_text = (
        f"{context_line}Input: {request.text.strip()}"
        if has_text
        else f"{context_line}Extract the transaction details from this receipt or payment screenshot."
    )

    raw_content = None

    if has_image and GEMINI_API_KEY:
        img_raw = request.image_base64.strip()
        mime_type = "image/jpeg"
        b64_data = img_raw
        if img_raw.startswith("data:") and ";base64," in img_raw:
            header, b64_data = img_raw.split(";base64,", 1)
            mime_type = header[5:] or "image/jpeg"

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_VISION_MODEL}:generateContent",
                    params={"key": GEMINI_API_KEY},
                    json={
                        "systemInstruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{
                            "parts": [
                                {"text": prompt_text},
                                {"inline_data": {"mime_type": mime_type, "data": b64_data}},
                            ]
                        }],
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "temperature": 0.1,
                        },
                    },
                )
        except httpx.RequestError as e:
            raise HTTPException(status_code=502, detail=f"Failed to reach Gemini API: {e}")

        if resp.status_code != 200:
            detail = resp.text
            try:
                detail = resp.json().get("error", {}).get("message", detail)
            except Exception:
                pass
            raise HTTPException(status_code=502, detail=f"Gemini vision error: {detail}")

        try:
            raw_content = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError) as e:
            raise HTTPException(status_code=502, detail=f"Unexpected Gemini response format: {e}")
    else:
        if not GROQ_API_KEY:
            raise HTTPException(status_code=500, detail="GROQ_API_KEY is not configured on the server.")

        user_content = [{"type": "text", "text": prompt_text}]
        if has_image:
            img_url = request.image_base64.strip()
            if not img_url.startswith("data:"):
                img_url = f"data:image/jpeg;base64,{img_url}"
            user_content.append({"type": "image_url", "image_url": {"url": img_url}})

        model = GROQ_VISION_MODEL if has_image else GROQ_TEXT_MODEL

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_content if has_image else prompt_text},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.1,
                    },
                )
        except httpx.RequestError as e:
            raise HTTPException(status_code=502, detail=f"Failed to reach Groq API: {e}")

        if resp.status_code != 200:
            detail = resp.text
            try:
                detail = resp.json().get("error", {}).get("message", detail)
            except Exception:
                pass
            if has_image and resp.status_code in (400, 404):
                detail = f"Vision parsing unavailable on model '{model}' ({detail}). Set GEMINI_API_KEY or enable a vision model in Groq Console."
            raise HTTPException(status_code=502, detail=detail)

        try:
            raw_content = resp.json()["choices"][0]["message"]["content"]
        except (KeyError, IndexError) as e:
            raise HTTPException(status_code=502, detail=f"Unexpected Groq response format: {e}")

    try:
        parsed = json.loads(raw_content)
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=502, detail=f"Invalid JSON returned by parser model: {e}")

    raw_amount = parsed.get("amount")
    try:
        amount = round(float(raw_amount), 2) if raw_amount is not None else None
    except (TypeError, ValueError):
        amount = None

    category = parsed.get("category") if parsed.get("category") in ALLOWED_CATEGORIES else None
    mood = parsed.get("mood") if parsed.get("mood") in ALLOWED_MOODS else None
    note = parsed.get("note")
    note = str(note).strip() if note else None
    date_time = parsed.get("date_time")
    date_time = str(date_time).strip() if date_time else None

    try:
        confidence = max(0.0, min(1.0, float(parsed.get("confidence", 0.7))))
    except (TypeError, ValueError):
        confidence = 0.7

    missing_fields = [
        field for field, val in (("amount", amount), ("category", category), ("mood", mood))
        if val is None
    ]

    return {
        "amount": amount,
        "category": category,
        "mood": mood,
        "note": note,
        "date_time": date_time,
        "is_discretionary": category in DISCRETIONARY_CATEGORIES if category else False,
        "confidence": round(confidence, 2),
        "missing_fields": missing_fields,
    }