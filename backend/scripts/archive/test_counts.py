import os as _os
_BACKEND_DIR = _os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))  # backend/
import sqlite3
import os

DB = os.path.join(_BACKEND_DIR, 'iveco_crm.db')
conn = sqlite3.connect(DB)
c = conn.cursor()

c.execute("SELECT count(*) FROM customers")
cust_count = c.fetchone()[0]

c.execute("SELECT count(*) FROM customer_contacts")
contact_count = c.fetchone()[0]

print(f"Total Customers: {cust_count}")
print(f"Total Contacts: {contact_count}")

conn.close()
