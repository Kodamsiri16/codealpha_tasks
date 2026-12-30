
from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import path
from django.conf import settings
from django.conf.urls.static import static

from store import views


urlpatterns = [

    # Admin
    path('admin/', admin.site.urls),

    # Home and Explore
    path('', views.home, name='home'),
    path('explore/', views.explore_products, name='explore_products'),

    # Authentication
    path('register/', views.register, name='register'),
    path(
        'login/',
        auth_views.LoginView.as_view(
            template_name='store/login.html'
        ),
        name='login'
    ),
    path(
        'logout/',
        auth_views.LogoutView.as_view(),
        name='logout'
    ),

    # Product management
    path('add-product/', views.add_product, name='add_product'),
    path('my-products/', views.my_products, name='my_products'),
    path(
        'seller-dashboard/',
        views.seller_dashboard,
        name='seller_dashboard'
    ),
    path('edit-product/<int:id>/', views.edit_product, name='edit_product'),
    path('delete-product/<int:id>/', views.delete_product, name='delete_product'),
    path('mark-sold/<int:id>/', views.mark_product_sold, name='mark_product_sold'),

    # Product details and reviews
    path('product/<int:id>/', views.product_detail, name='product_detail'),
    path('add-review/<int:id>/', views.add_review, name='add_review'),

    # Seller profile and seller reviews
    path(
        'seller/<int:seller_id>/',
        views.seller_profile,
        name='seller_profile'
    ),
    path(
        'seller/<int:seller_id>/review/<int:order_id>/',
        views.add_seller_review,
        name='add_seller_review'
    ),

    # Wishlist
    path('add-wishlist/<int:id>/', views.add_to_wishlist, name='add_to_wishlist'),
    path('my-wishlist/', views.my_wishlist, name='my_wishlist'),
    path('remove-wishlist/<int:id>/', views.remove_from_wishlist, name='remove_from_wishlist'),

    # Cart
    path('add-to-cart/<int:id>/', views.add_to_cart, name='add_to_cart'),
    path('remove-from-cart/<int:id>/', views.remove_from_cart, name='remove_from_cart'),
    path('cart/', views.view_cart, name='view_cart'),

    # Checkout and orders
    path('checkout/', views.checkout, name='checkout'),
    path('my-orders/', views.my_orders, name='my_orders'),

]


# Serve uploaded media files during development
if settings.DEBUG:
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT
    )
