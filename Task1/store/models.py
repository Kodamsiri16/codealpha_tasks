
from django.db import models
from django.conf import settings
from django.core.validators import MinValueValidator


class Product(models.Model):

    CATEGORY_CHOICES = [
        ('Books', 'Books'),
        ('Electronics', 'Electronics'),
        ('Clothing', 'Clothing'),
        ('Furniture', 'Furniture'),
        ('Stationery', 'Stationery'),
        ('Home & Living', 'Home & Living'),
        ('Accessories', 'Accessories'),
        ('Art & Crafts', 'Art & Crafts'),
        ('Sports & Fitness', 'Sports & Fitness'),
        ('Others', 'Others'),
    ]

    CONDITION_CHOICES = [
        ('Like New', 'Like New'),
        ('Good', 'Good'),
        ('Used', 'Used'),
    ]

    name = models.CharField(max_length=200)
    description = models.TextField()

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0.01)]
    )

    category = models.CharField(
        max_length=50,
        choices=CATEGORY_CHOICES
    )

    condition = models.CharField(
        max_length=20,
        choices=CONDITION_CHOICES
    )

    image = models.ImageField(
        upload_to='products/',
        blank=True,
        null=True
    )

    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE
    )

    is_available = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


# Existing Product Review model - preserved
class Review(models.Model):

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='reviews'
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE
    )

    rating = models.IntegerField(
        choices=[
            (1, '1 Star'),
            (2, '2 Stars'),
            (3, '3 Stars'),
            (4, '4 Stars'),
            (5, '5 Stars'),
        ]
    )

    comment = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user} - {self.product} - {self.rating}"


class Wishlist(models.Model):

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE
    )

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'product')

    def __str__(self):
        return f"{self.user} - {self.product}"


class Order(models.Model):

    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE
    )

    total_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Order {self.id} - {self.buyer}"


class OrderItem(models.Model):

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='items'
    )

    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT
    )

    quantity = models.PositiveIntegerField(default=1)

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    def __str__(self):
        return f"{self.product.name} - Order {self.order.id}"


# New Seller Review model
class SellerReview(models.Model):

    RATING_CHOICES = [
        (1, '⭐ - Bad transaction experience'),
        (2, '⭐⭐ - Poor communication or misleading details'),
        (3, '⭐⭐⭐ - Average experience'),
        (4, '⭐⭐⭐⭐ - Good seller, product as described'),
        (5, '⭐⭐⭐⭐⭐ - Trusted seller, good communication'),
    ]

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='seller_reviews'
    )

    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='received_seller_reviews'
    )

    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='given_seller_reviews'
    )

    rating = models.IntegerField(choices=RATING_CHOICES)

    comment = models.TextField()

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('order', 'seller')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.buyer} reviewed {self.seller} - {self.rating}"
