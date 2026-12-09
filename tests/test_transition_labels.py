import os
import unittest


class TestTransitionLabelSubsystem(unittest.TestCase):
    def test_module_and_index_integration(self):
        repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        js_path = os.path.join(repo_root, "transition_label_subsystem.js")
        html_path = os.path.join(repo_root, "index.html")

        self.assertTrue(os.path.exists(js_path), "transition_label_subsystem.js should exist")
        with open(js_path, "r", encoding="utf-8") as f:
            js_code = f.read()

        # 驗證規格要求的關鍵結構與功能皆存在
        for token in [
            "inheritedGuards",
            "precode",
            "postcode",
            "smdName",
            "operationSignature",
            "paReference",
            "paExpression",
            "normalOffset",
            "manualBreaks",
        ]:
            self.assertIn(token, js_code)

        if os.path.exists(html_path):
            with open(html_path, "r", encoding="utf-8") as f:
                html_code = f.read()
            self.assertIn("transition_label_subsystem.js", html_code)


if __name__ == "__main__":
    unittest.main()