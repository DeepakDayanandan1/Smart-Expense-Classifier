"""Register PyMySQL as MySQLdb so Django ORM works seamlessly with MySQL on any OS."""
try:
    import pymysql

    pymysql.install_as_MySQLdb()
except ImportError:
    pass
