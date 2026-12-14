from conftest import register


def setup_board(client, h):
    ws = client.post("/workspaces", json={"name": "Acme"}, headers=h).json()
    p = client.post(f"/workspaces/{ws['id']}/projects", json={"name": "Site"}, headers=h).json()
    return ws, p


def test_auth_flow(client):
    h = register(client, "a@x.com", "Ann")
    assert client.get("/auth/me", headers=h).json()["name"] == "Ann"
    assert client.post("/auth/register", json={"email": "A@x.com", "name": "Dup", "password": "password123"}).status_code == 409
    assert client.post("/auth/login", json={"email": "a@x.com", "password": "wrong-pass"}).status_code == 401
    assert client.get("/auth/me").status_code == 401


def test_roles_enforced(client):
    owner, viewer, outsider = register(client, "o@x.com"), register(client, "v@x.com"), register(client, "z@x.com")
    ws, p = setup_board(client, owner)
    client.post(f"/workspaces/{ws['id']}/members", json={"email": "v@x.com", "role": "viewer"}, headers=owner)
    assert client.get(f"/projects/{p['id']}/board", headers=viewer).status_code == 200
    assert client.post(f"/projects/{p['id']}/tasks", json={"title": "x"}, headers=viewer).status_code == 403
    assert client.get(f"/projects/{p['id']}/board", headers=outsider).status_code == 404


def test_move_task_ordering(client):
    h = register(client, "a@x.com")
    _, p = setup_board(client, h)
    ids = [client.post(f"/projects/{p['id']}/tasks", json={"title": f"t{i}"}, headers=h).json()["id"] for i in range(3)]
    board = client.get(f"/projects/{p['id']}/board", headers=h).json()
    todo, doing = board["columns"][0], board["columns"][1]
    assert [t["id"] for t in todo["tasks"]] == ids
    client.post(f"/tasks/{ids[2]}/move", json={"column_id": todo["id"], "after_task_id": ids[0]}, headers=h)
    client.post(f"/tasks/{ids[1]}/move", json={"column_id": doing["id"]}, headers=h)
    board = client.get(f"/projects/{p['id']}/board", headers=h).json()
    assert [t["id"] for t in board["columns"][0]["tasks"]] == [ids[0], ids[2]]
    assert [t["id"] for t in board["columns"][1]["tasks"]] == [ids[1]]


def test_last_owner_cannot_be_demoted(client):
    h = register(client, "o@x.com")
    ws, _ = setup_board(client, h)
    me = client.get(f"/workspaces/{ws['id']}/members", headers=h).json()[0]
    r = client.patch(f"/workspaces/{ws['id']}/members/{me['id']}", json={"role": "member"}, headers=h)
    assert r.status_code == 400


def test_assignment_creates_notification(client):
    owner, dev = register(client, "o@x.com", "Olive"), register(client, "d@x.com", "Dev")
    ws, p = setup_board(client, owner)
    client.post(f"/workspaces/{ws['id']}/members", json={"email": "d@x.com"}, headers=owner)
    dev_id = client.get("/auth/me", headers=dev).json()["id"]
    client.post(f"/projects/{p['id']}/tasks", json={"title": "Ship it", "assignee_id": dev_id}, headers=owner)
    notes = client.get("/notifications", headers=dev).json()
    assert any("Ship it" in n["message"] for n in notes)
    client.post("/notifications/read-all", headers=dev)
    assert all(n["read"] for n in client.get("/notifications", headers=dev).json())
    assert client.post("/tasks/1/move", json={"column_id": 1}, headers=register(client, "x@x.com")).status_code == 404
