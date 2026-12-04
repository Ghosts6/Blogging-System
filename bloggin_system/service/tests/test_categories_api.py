import pytest

@pytest.mark.django_db(transaction=True)
def test_create_category(auth_client):
    # Create a category (auth required)
    response = auth_client.post("/categories/", json={"name": "New Category"})
    assert response.status_code == 200
    assert response.json()["name"] == "New Category"

@pytest.mark.django_db(transaction=True)
def test_list_categories(auth_client):
    # Clean up any existing categories from previous runs
    from service.models import Category
    Category.objects.filter(name__in=["Category 1", "Category 2"]).delete()
    
    # Create some categories via API
    response = auth_client.post("/categories/", json={"name": "Category 1"})
    assert response.status_code == 200
    response = auth_client.post("/categories/", json={"name": "Category 2"})
    assert response.status_code == 200

    # List the categories
    response = auth_client.get("/categories/")
    assert response.status_code == 200
    categories = response.json()
    category_names = [cat["name"] for cat in categories]
    assert "Category 1" in category_names
    assert "Category 2" in category_names

@pytest.mark.django_db(transaction=True)
def test_update_category(auth_client):
    # Create a category
    response = auth_client.post("/categories/", json={"name": "Category to update"})
    assert response.status_code == 200
    category_id = response.json()["id"]

    # Update the category
    response = auth_client.put(f"/categories/{category_id}/", json={"name": "Updated category"})
    assert response.status_code == 200
    assert response.json()["name"] == "Updated category"

@pytest.mark.django_db(transaction=True)
def test_delete_category(auth_client):
    # Clean up any existing category with this name
    from service.models import Category
    Category.objects.filter(name="Category to delete").delete()
    
    # Create a category
    response = auth_client.post("/categories/", json={"name": "Category to delete"})
    assert response.status_code == 200
    category_id = response.json()["id"]

    # Delete the category
    response = auth_client.delete(f"/categories/{category_id}/")
    assert response.status_code == 200
    assert response.json()["message"] == "Category deleted successfully"

    # Verify that the category is deleted
    response = auth_client.get("/categories/")
    assert response.status_code == 200
    categories = response.json()
    category_names = [cat["name"] for cat in categories]
    assert "Category to delete" not in category_names

@pytest.mark.django_db(transaction=True)
def test_delete_category_not_found(auth_client):
    """Test deleting non-existent category"""
    response = auth_client.delete("/categories/999/")
    assert response.status_code == 404
    assert "Category not found" in response.json()["detail"]

@pytest.mark.django_db(transaction=True)
def test_update_category_not_found(auth_client):
    """Test updating non-existent category"""
    response = auth_client.put("/categories/999/", json={"name": "Updated name"})
    assert response.status_code == 404
    assert "Category not found" in response.json()["detail"]

@pytest.mark.django_db(transaction=True)
def test_create_category_invalid_data(auth_client):
    """Test creating category with missing name"""
    response = auth_client.post("/categories/", json={})
    assert response.status_code == 422

@pytest.mark.django_db(transaction=True)
def test_update_category_invalid_data(auth_client):
    """Test updating category with missing name"""
    # Create category first
    response = auth_client.post("/categories/", json={"name": "Test Category"})
    assert response.status_code == 200
    category_id = response.json()["id"]
    
    # Try to update without name
    response = auth_client.put(f"/categories/{category_id}/", json={})
    assert response.status_code == 422


@pytest.mark.django_db(transaction=True)
def test_category_writes_require_auth(client):
    from service.models import Category
    category = Category.objects.create(name="Locked")
    assert client.post("/categories/", json={"name": "Nope"}).status_code == 401
    assert client.put(f"/categories/{category.id}/", json={"name": "Nope"}).status_code == 401
    assert client.delete(f"/categories/{category.id}/").status_code == 401
    assert Category.objects.filter(id=category.id, name="Locked").exists()


@pytest.mark.django_db(transaction=True)
def test_create_category_duplicate_name(auth_client):
    from service.models import Category
    Category.objects.filter(name__iexact="Dupe").delete()
    assert auth_client.post("/categories/", json={"name": "Dupe"}).status_code == 200
    response = auth_client.post("/categories/", json={"name": "  dupe "})
    assert response.status_code == 400
    assert "already exists" in response.json()["detail"]


@pytest.mark.django_db(transaction=True)
def test_list_categories_counts_published_articles(auth_client, test_user):
    from service.models import Article, Category
    category = Category.objects.create(name="Counted")
    published = Article.objects.create(title="P", content="c", author=test_user, status="published")
    draft = Article.objects.create(title="D", content="c", author=test_user, status="draft")
    published.categories.add(category)
    draft.categories.add(category)
    data = {c["name"]: c for c in auth_client.get("/categories/").json()}
    assert data["Counted"]["article_count"] == 1


@pytest.mark.django_db(transaction=True)
def test_list_tags(client, test_user):
    from service.models import Article
    Article.objects.all().delete()
    Article.objects.create(title="A", content="c", author=test_user, status="published", tags="Python, django")
    Article.objects.create(title="B", content="c", author=test_user, status="published", tags="python")
    Article.objects.create(title="C", content="c", author=test_user, status="draft", tags="secret")
    tags = client.get("/tags/").json()
    assert tags[0] == {"name": "python", "count": 2}
    assert {"name": "django", "count": 1} in tags
    assert all(t["name"] != "secret" for t in tags)
