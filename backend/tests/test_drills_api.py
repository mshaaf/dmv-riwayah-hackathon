from fastapi.testclient import TestClient
from app.main import app, _drill_catalog


def test_catalog_validates_and_endpoint_filters():
    rows = _drill_catalog()   # every YAML row must parse as a DrillRow
    assert len(rows) == 80    # full imported library
    assert len({d.id for d in rows}) == len(rows)   # ids unique

    client = TestClient(app)
    assert len(client.get("/drills").json()) == len(rows)
    shooting = client.get("/drills", params={"category": "shooting"}).json()
    assert shooting and all(d["category"] == "shooting" for d in shooting)
    assert client.get("/drills", params={"category": "quidditch"}).json() == []


def test_library_taxonomy_populated():
    rows = _drill_catalog()
    # Every drill belongs to exactly one of position / style; tags come from the file.
    assert all(bool(d.position) != bool(d.style) for d in rows)
    assert {d.position for d in rows if d.position} >= {"goalkeeper", "striker", "winger"}
    assert {d.style for d in rows if d.style} == {"tiki_taka", "gegenpressing", "brazilian", "direct"}
    assert any("cv" in d.tags for d in rows) and any("hero" in d.tags for d in rows)
