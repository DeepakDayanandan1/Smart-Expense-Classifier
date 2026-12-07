"""Cross-platform production WSGI server launcher tuned for concurrent multi-user traffic."""
import os
from dotenv import load_dotenv

load_dotenv()

from config.wsgi import application  # noqa: E402

if __name__ == '__main__':
    from waitress import serve

    port = int(os.getenv('PORT', '5001'))
    host = os.getenv('HOST', '0.0.0.0')
    print('=======================================================')
    print(f'Finora (Django Production) on http://localhost:{port}')
    print('Threads: 16 | Max Connections: 200 | SQLite WAL Enabled')
    print('=======================================================')
    serve(
        application,
        host=host,
        port=port,
        threads=16,
        connection_limit=200,
        channel_timeout=60,
        backlog=1024,
    )
