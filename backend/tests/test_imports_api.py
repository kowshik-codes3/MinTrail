from fastapi.testclient import TestClient

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}

SAMPLE_CSV = (
    "Sample Bank Ltd\n"
    "Txn Date,Narration,Chq./Ref.No.,Withdrawal,Deposit,Closing Balance\n"
    "01/12/2026,MONTHLY SALARY,SAL-01,,125000.00,125000.00\n"
    "02/12/2026,SWIGGY DINNER,UPI-01,500.00,,124500.00\n"
    "03/12/2026,UNKNOWN MERCHANT,UPI-02,250.00,,124250.00\n"
).encode("utf-8")


def test_import_rejects_xls_and_pdf(client: TestClient) -> None:
    r_xls = client.post("/imports/preview", headers=AUTH_A, files={"file": ("bank.xls", b"data", "application/vnd.ms-excel")})
    assert r_xls.status_code == 400
    assert "not supported yet" in r_xls.json()["detail"]

    r_pdf = client.post("/imports/preview", headers=AUTH_A, files={"file": ("bank.pdf", b"data", "application/pdf")})
    assert r_pdf.status_code == 400
    assert "not supported yet" in r_pdf.json()["detail"]


def test_preview_saves_nothing_confirm_saves_and_reupload_skips(client: TestClient) -> None:
    preview = client.post(
        "/imports/preview",
        headers=AUTH_A,
        files={"file": ("dec.csv", SAMPLE_CSV, "text/csv")},
    )
    assert preview.status_code == 200
    pdata = preview.json()
    assert pdata["new_count"] == 3
    assert pdata["duplicate_count"] == 0
    assert pdata["uncategorised_count"] == 1
    assert client.get("/transactions", headers=AUTH_A).json() == []

    confirm = client.post(
        "/imports/confirm",
        headers=AUTH_A,
        files={"file": ("dec.csv", SAMPLE_CSV, "text/csv")},
    )
    assert confirm.status_code == 200
    cdata = confirm.json()
    assert cdata["imported"] == 3
    assert cdata["skipped"] == 0
    assert cdata["uncategorised"] == 1

    saved_txs = client.get("/transactions", headers=AUTH_A).json()
    assert len(saved_txs) == 3
    assert all(tx["source"] == "statement" for tx in saved_txs)

    # Re-upload adds nothing
    reupload = client.post(
        "/imports/confirm",
        headers=AUTH_A,
        files={"file": ("dec.csv", SAMPLE_CSV, "text/csv")},
    )
    assert reupload.status_code == 200
    assert reupload.json()["imported"] == 0
    assert reupload.json()["skipped"] == 3


def test_import_user_isolation(client: TestClient) -> None:
    # User A imports
    r_a = client.post("/imports/confirm", headers=AUTH_A, files={"file": ("dec.csv", SAMPLE_CSV, "text/csv")})
    assert r_a.status_code == 200
    assert r_a.json()["imported"] == 3

    # User B uploading the same file sees all rows as NEW (not duplicates of A)
    p_b = client.post("/imports/preview", headers=AUTH_B, files={"file": ("dec.csv", SAMPLE_CSV, "text/csv")})
    assert p_b.status_code == 200
    assert p_b.json()["new_count"] == 3
    assert p_b.json()["duplicate_count"] == 0
    assert client.get("/transactions", headers=AUTH_B).json() == []


def test_patch_category_saves_payee_label_for_future_imports_and_isolates_users(client: TestClient) -> None:
    # User A imports SAMPLE_CSV (UNKNOWN MERCHANT is Uncategorised)
    client.post("/imports/confirm", headers=AUTH_A, files={"file": ("dec.csv", SAMPLE_CSV, "text/csv")})
    txs_a = client.get("/transactions", headers=AUTH_A).json()
    unknown_tx = next(t for t in txs_a if t["description"] == "UNKNOWN MERCHANT")
    assert unknown_tx["category"] == "Uncategorised"

    # User B cannot update User A's transaction
    forbidden = client.patch(
        f"/transactions/{unknown_tx['id']}",
        headers=AUTH_B,
        json={"category": "Shopping"},
    )
    assert forbidden.status_code == 404

    # User A updates category -> saves payee label
    updated = client.patch(
        f"/transactions/{unknown_tx['id']}",
        headers=AUTH_A,
        json={"category": "Shopping"},
    )
    assert updated.status_code == 200
    assert updated.json()["category"] == "Shopping"

    # Future import for User A auto-applies "Shopping"
    future_csv = (
        "Date,Description,Debit,Credit,Balance,Ref\n"
        "10/12/2026,UNKNOWN MERCHANT,300.00,,123950.00,UPI-NEW\n"
    ).encode("utf-8")
    preview_a = client.post("/imports/preview", headers=AUTH_A, files={"file": ("next.csv", future_csv, "text/csv")})
    assert preview_a.status_code == 200
    assert preview_a.json()["rows"][0]["category"] == "Shopping"

    # User B does NOT inherit User A's payee label
    preview_b = client.post("/imports/preview", headers=AUTH_B, files={"file": ("next.csv", future_csv, "text/csv")})
    assert preview_b.status_code == 200
    assert preview_b.json()["rows"][0]["category"] == "Uncategorised"
