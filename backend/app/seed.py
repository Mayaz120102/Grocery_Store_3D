from sqlalchemy import select

from .models import Product

DATA = [
    ("produce", "Tomatoes", 80, "kg", "🍅"), ("produce", "Potatoes", 45, "kg", "🥔"),
    ("produce", "Bananas", 70, "dozen", "🍌"), ("produce", "Carrots", 90, "kg", "🥕"),
    ("dairy", "Milk", 95, "litre", "🥛"), ("dairy", "Eggs", 140, "dozen", "🥚"),
    ("dairy", "Butter", 260, "200g", "🧈"), ("dairy", "Cheese", 320, "200g", "🧀"),
    ("bakery", "Bread", 60, "loaf", "🍞"), ("bakery", "Croissant", 55, "piece", "🥐"),
    ("bakery", "Cake slice", 120, "piece", "🍰"), ("bakery", "Biscuits", 40, "pack", "🍪"),
    ("snacks", "Chips", 30, "pack", "🥔"), ("snacks", "Chocolate", 150, "bar", "🍫"),
    ("snacks", "Nuts", 220, "250g", "🥜"), ("snacks", "Noodles", 25, "pack", "🍜"),
    ("drinks", "Orange juice", 110, "litre", "🍊"), ("drinks", "Tea", 180, "250g", "🍵"),
    ("drinks", "Coffee", 350, "100g", "☕"), ("drinks", "Water", 20, "bottle", "💧"),
    ("household", "Soap", 45, "bar", "🧼"), ("household", "Detergent", 210, "kg", "🧴"),
    ("household", "Tissue", 80, "box", "🧻"), ("household", "Sponge", 35, "pack", "🧽"),
]


def seed(db):
    if db.scalar(select(Product.id).limit(1)):
        return
    db.add_all(Product(section=s, name=n, price=p, unit=u, emoji=e, stock=50) for s, n, p, u, e in DATA)
    db.commit()
