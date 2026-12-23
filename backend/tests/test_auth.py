import unittest
from services.security import hash_password, verify_password, token_hash
from api.auth import admin_user
from fastapi import HTTPException


class SecurityTests(unittest.TestCase):
    def test_password_hashes_are_salted_and_verified(self):
        first = hash_password("a long test password")
        second = hash_password("a long test password")
        self.assertNotEqual(first, second)
        self.assertTrue(verify_password("a long test password", first))
        self.assertFalse(verify_password("wrong", first))
        self.assertFalse(verify_password("wrong", None))

    def test_token_hash_and_admin_access(self):
        self.assertEqual(len(token_hash("sample")), 64)
        with self.assertRaises(HTTPException) as error:
            admin_user({"role": "inspector"})
        self.assertEqual(error.exception.status_code, 403)
        self.assertEqual(admin_user({"role": "admin"})["role"], "admin")


if __name__ == "__main__":
    unittest.main()
