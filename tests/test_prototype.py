import json, os, unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

class TestBrowserPrototype(unittest.TestCase):
    def test_files_and_sample_json(self):
        for name in ('index.html', 'sample_diagram.json', 'group_l_assignment_specification.md'):
            self.assertTrue(os.path.exists(os.path.join(ROOT, name)), f'Missing {name}')
        with open(os.path.join(ROOT, 'sample_diagram.json'), encoding='utf-8') as f:
            data = json.load(f)
        self.assertIn('lifelines', data)
        self.assertIn('messages', data)
        self.assertIn('fragments', data)

if __name__ == '__main__':
    unittest.main()
