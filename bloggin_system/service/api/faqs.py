from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from service.api.deps import get_current_user, user_out
from service.models import FAQ
from service.schemas import FAQSerializer

router = APIRouter()


class FAQCreate(BaseModel):
    question: str = Field(min_length=1, max_length=255)
    answer: str = Field(min_length=1)


def _faq_out(faq: FAQ) -> FAQSerializer:
    return FAQSerializer(
        id=faq.id,
        question=faq.question,
        answer=faq.answer,
        created_by=user_out(faq.created_by),
    )


def _get_own_faq(faq_id: int, user) -> FAQ:
    try:
        return FAQ.objects.select_related("created_by__profile").get(id=faq_id, created_by=user)
    except FAQ.DoesNotExist:
        raise HTTPException(status_code=404, detail="FAQ not found")


@router.post("/faqs/", response_model=FAQSerializer)
def create_faq(faq: FAQCreate, user=Depends(get_current_user)):
    new_faq = FAQ.objects.create(question=faq.question, answer=faq.answer, created_by=user)
    return _faq_out(new_faq)


@router.get("/faqs/", response_model=List[FAQSerializer])
def list_faqs():
    faqs = FAQ.objects.select_related("created_by__profile").order_by("created_at", "id")
    return [_faq_out(faq) for faq in faqs]


@router.get("/faqs/{faq_id}/", response_model=FAQSerializer)
def get_faq(faq_id: int):
    try:
        return _faq_out(FAQ.objects.select_related("created_by__profile").get(id=faq_id))
    except FAQ.DoesNotExist:
        raise HTTPException(status_code=404, detail="FAQ not found")


@router.put("/faqs/{faq_id}/", response_model=FAQSerializer)
def update_faq(faq_id: int, faq: FAQCreate, user=Depends(get_current_user)):
    existing_faq = _get_own_faq(faq_id, user)
    existing_faq.question = faq.question
    existing_faq.answer = faq.answer
    existing_faq.save()
    return _faq_out(existing_faq)


@router.delete("/faqs/{faq_id}/")
def delete_faq(faq_id: int, user=Depends(get_current_user)):
    _get_own_faq(faq_id, user).delete()
    return {"message": "FAQ deleted successfully"}
