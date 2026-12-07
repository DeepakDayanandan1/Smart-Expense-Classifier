"""Cross-platform production WSGI server launcher (Waitress on Windows, Gunicorn hint on Linux)."""
import os
from dotenv import load_dotenv

load_dotenv()

from config.wsgi import application  # noqa: E402

if __name__ == '__main__':
    from waitress import serve

    port = int(os.getenv('PORT', '5001'))
    host = os.getenv('HOST', '0.0.0.0')
    print('=======================================================')
    print(f'Smart Expense Classifier (Django Production) on http://localhost:{port}')
    print('=======================================================')
    serve(application, host=host, port=port, threads=6)
