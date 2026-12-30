
from django.contrib import admin
from .models import Product


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('name', 'price', 'category', 'condition', 'seller', 'is_available')
    
    list_filter = ('category', 'condition', 'is_available')
    
    search_fields = ('name', 'description')
