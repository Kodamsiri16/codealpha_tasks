
from datetime import timedelta
from decimal import Decimal

from django.contrib import messages
from django.contrib.auth import get_user_model
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import UserCreationForm
from django.db import transaction
from django.db.models import Avg, Q, Sum, F, ExpressionWrapper, DecimalField
from django.db.models.deletion import ProtectedError
from django.shortcuts import render, redirect, get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_POST

from .forms import ProductForm, ReviewForm
from .models import (
    Product,
    Wishlist,
    Order,
    OrderItem,
    Review,
    SellerReview,
)


# --------------------------------------------------
# HOME PAGE
# --------------------------------------------------

def home(request):
    query = request.GET.get('q', '').strip()
    selected_category = request.GET.get('category', '')
    selected_sort = request.GET.get('sort', '')

    products = Product.objects.filter(is_available=True)

    if query:
        products = products.filter(
            Q(name__icontains=query) |
            Q(description__icontains=query) |
            Q(category__icontains=query)
        )

    if selected_category:
        products = products.filter(category=selected_category)

    if selected_sort == 'price_low':
        products = products.order_by('price')
    elif selected_sort == 'price_high':
        products = products.order_by('-price')
    elif selected_sort == 'oldest':
        products = products.order_by('created_at')
    else:
        products = products.order_by('-created_at')

    seven_days_ago = timezone.now() - timedelta(days=7)

    featured_products = Product.objects.filter(
        is_available=True
    ).order_by('-created_at')[:4]

    recent_products = Product.objects.filter(
        is_available=True,
        created_at__gte=seven_days_ago
    ).order_by('-created_at')[:4]

    context = {
        'products': products,
        'featured_products': featured_products,
        'recent_products': recent_products,
        'query': query,
        'selected_category': selected_category,
        'selected_sort': selected_sort,
        'seven_days_ago': seven_days_ago,
    }

    return render(request, 'store/home.html', context)


# --------------------------------------------------
# EXPLORE PRODUCTS
# --------------------------------------------------

def explore_products(request):
    query = request.GET.get('q', '').strip()
    selected_category = request.GET.get('category', '')
    selected_sort = request.GET.get('sort', '')

    products = Product.objects.filter(is_available=True)

    if query:
        products = products.filter(
            Q(name__icontains=query) |
            Q(description__icontains=query) |
            Q(category__icontains=query)
        )

    if selected_category:
        products = products.filter(category=selected_category)

    if selected_sort == 'price_low':
        products = products.order_by('price')
    elif selected_sort == 'price_high':
        products = products.order_by('-price')
    elif selected_sort == 'oldest':
        products = products.order_by('created_at')
    else:
        products = products.order_by('-created_at')

    context = {
        'products': products,
        'query': query,
        'selected_category': selected_category,
        'selected_sort': selected_sort,
    }

    return render(request, 'store/explore.html', context)


# --------------------------------------------------
# PRODUCT DETAILS
# --------------------------------------------------

def product_detail(request, id):
    product = get_object_or_404(Product, id=id)

    average_rating = product.reviews.aggregate(
        Avg('rating')
    )['rating__avg']

    seller_reviews = SellerReview.objects.filter(
        seller=product.seller
    )

    seller_average_rating = seller_reviews.aggregate(
        Avg('rating')
    )['rating__avg'] or 0

    seller_total_reviews = seller_reviews.count()

    is_owner = (
        request.user.is_authenticated and
        product.seller_id == request.user.id
    )

    has_reviewed = False
    has_purchased = False
    can_review = False
    reviewable_orders = Order.objects.none()

    if request.user.is_authenticated:

        has_reviewed = product.reviews.filter(
            user=request.user
        ).exists()

        has_purchased = OrderItem.objects.filter(
            order__buyer=request.user,
            product=product
        ).exists()

        can_review = (
            has_purchased and
            not has_reviewed and
            not is_owner
        )

        reviewable_orders = Order.objects.filter(
            buyer=request.user,
            items__product__seller=product.seller
        ).exclude(
            seller_reviews__seller=product.seller
        ).distinct()

    context = {
        'product': product,
        'average_rating': average_rating,
        'is_owner': is_owner,
        'has_reviewed': has_reviewed,
        'has_purchased': has_purchased,
        'can_review': can_review,
        'seller_average_rating': seller_average_rating,
        'seller_total_reviews': seller_total_reviews,
        'reviewable_orders': reviewable_orders,
    }

    return render(request, 'store/product_detail.html', context)


# --------------------------------------------------
# ADD TO CART
# --------------------------------------------------

@require_POST
def add_to_cart(request, id):
    product = get_object_or_404(Product, id=id)

    if not product.is_available:
        messages.error(request, 'This product is already sold.')
        return redirect('product_detail', id=id)

    if request.user.is_authenticated and product.seller_id == request.user.id:
        messages.error(request, 'You cannot add your own product to cart.')
        return redirect('product_detail', id=id)

    cart = request.session.get('cart', {})

    cart[str(product.id)] = 1

    request.session['cart'] = cart
    request.session.modified = True

    messages.success(request, 'Product added to your cart.')

    return redirect('view_cart')


# --------------------------------------------------
# VIEW CART
# --------------------------------------------------

def view_cart(request):
    cart = request.session.get('cart', {})
    products = []
    total = 0

    valid_cart = {}

    for product_id in list(cart.keys()):
        try:
            product = Product.objects.get(
                id=int(product_id),
                is_available=True
            )
        except (Product.DoesNotExist, ValueError, TypeError):
            continue

        if request.user.is_authenticated and product.seller_id == request.user.id:
            continue

        quantity = 1
        subtotal = product.price

        valid_cart[str(product.id)] = 1

        products.append({
            'product': product,
            'quantity': quantity,
            'subtotal': subtotal,
        })

        total += subtotal

    request.session['cart'] = valid_cart
    request.session.modified = True

    context = {
        'products': products,
        'total': total,
    }

    return render(request, 'store/cart.html', context)


# --------------------------------------------------
# REMOVE FROM CART
# --------------------------------------------------

@login_required
@require_POST
def remove_from_cart(request, id):
    cart = request.session.get('cart', {})

    cart.pop(str(id), None)

    request.session['cart'] = cart
    request.session.modified = True

    messages.success(request, 'Product removed from cart.')

    return redirect('view_cart')


# --------------------------------------------------
# REGISTER
# --------------------------------------------------

def register(request):
    if request.method == 'POST':
        form = UserCreationForm(request.POST)

        if form.is_valid():
            form.save()
            messages.success(request, 'Account created successfully.')
            return redirect('login')
    else:
        form = UserCreationForm()

    return render(request, 'store/register.html', {'form': form})


# --------------------------------------------------
# ADD PRODUCT
# --------------------------------------------------

@login_required
def add_product(request):
    if request.method == 'POST':
        form = ProductForm(request.POST, request.FILES)

        if form.is_valid():
            product = form.save(commit=False)
            product.seller = request.user
            product.save()

            messages.success(request, 'Product added successfully.')
            return redirect('my_products')
    else:
        form = ProductForm()

    return render(request, 'store/add_product.html', {'form': form})


# --------------------------------------------------
# MY PRODUCTS
# --------------------------------------------------

@login_required
def my_products(request):
    available_products = Product.objects.filter(
        seller=request.user,
        is_available=True
    ).order_by('-created_at')

    sold_products = Product.objects.filter(
        seller=request.user,
        is_available=False
    ).order_by('-created_at')

    context = {
        'available_products': available_products,
        'sold_products': sold_products,
    }

    return render(request, 'store/my_products.html', context)


# --------------------------------------------------
# SELLER DASHBOARD
# --------------------------------------------------

@login_required
def seller_dashboard(request):

    seller_products = Product.objects.filter(
        seller=request.user
    )

    total_listings = seller_products.count()

    available_products = seller_products.filter(
        is_available=True
    ).count()

    sold_products = seller_products.filter(
        is_available=False
    ).count()

    sales = OrderItem.objects.filter(
        product__seller=request.user
    )

    total_sales = sales.aggregate(
        total=Sum(
            ExpressionWrapper(
                F('price') * F('quantity'),
                output_field=DecimalField(
                    max_digits=12,
                    decimal_places=2
                )
            )
        )
    )['total'] or Decimal('0.00')

    recent_sales = sales.select_related(
        'product',
        'order',
        'order__buyer'
    ).order_by('-order__created_at')[:5]

    for sale in recent_sales:
        sale.subtotal = sale.price * sale.quantity

    seller_reviews = SellerReview.objects.filter(
        seller=request.user
    ).select_related(
        'buyer',
        'order'
    ).order_by('-created_at')

    review_data = seller_reviews.aggregate(
        average=Avg('rating')
    )

    average_rating = review_data['average'] or 0
    total_reviews = seller_reviews.count()
    recent_reviews = seller_reviews[:5]

    context = {
        'total_listings': total_listings,
        'available_products': available_products,
        'sold_products': sold_products,
        'total_sales': total_sales,
        'recent_sales': recent_sales,
        'average_rating': average_rating,
        'total_reviews': total_reviews,
        'recent_reviews': recent_reviews,
    }

    return render(
        request,
        'store/seller_dashboard.html',
        context
    )


# --------------------------------------------------
# EDIT PRODUCT
# --------------------------------------------------

@login_required
def edit_product(request, id):
    product = get_object_or_404(
        Product,
        id=id,
        seller=request.user
    )

    if not product.is_available:
        messages.error(request, 'Sold products cannot be edited.')
        return redirect('my_products')

    if request.method == 'POST':
        form = ProductForm(
            request.POST,
            request.FILES,
            instance=product
        )

        if form.is_valid():
            form.save()
            messages.success(request, 'Product updated successfully.')
            return redirect('my_products')
    else:
        form = ProductForm(instance=product)

    return render(request, 'store/edit_product.html', {
        'form': form,
        'product': product,
    })


# --------------------------------------------------
# DELETE PRODUCT
# --------------------------------------------------

@login_required
def delete_product(request, id):
    product = get_object_or_404(
        Product,
        id=id,
        seller=request.user
    )

    if request.method == 'POST':
        try:
            product.delete()
            messages.success(request, 'Product deleted successfully.')
        except ProtectedError:
            messages.error(
                request,
                'This product has an order history and cannot be deleted.'
            )

        return redirect('my_products')

    return render(request, 'store/delete_product.html', {
        'product': product,
    })


# --------------------------------------------------
# EXISTING PRODUCT REVIEW
# --------------------------------------------------

@login_required
def add_review(request, id):
    product = get_object_or_404(Product, id=id)

    if product.seller_id == request.user.id:
        messages.error(request, 'You cannot review your own product.')
        return redirect('product_detail', id=id)

    has_purchased = OrderItem.objects.filter(
        order__buyer=request.user,
        product=product
    ).exists()

    if not has_purchased:
        messages.error(
            request,
            'You can review only products you have purchased.'
        )
        return redirect('product_detail', id=id)

    if product.reviews.filter(user=request.user).exists():
        messages.error(request, 'You have already reviewed this product.')
        return redirect('product_detail', id=id)

    if request.method == 'POST':
        form = ReviewForm(request.POST)

        if form.is_valid():
            review = form.save(commit=False)
            review.product = product
            review.user = request.user
            review.save()

            messages.success(request, 'Review submitted successfully.')
            return redirect('product_detail', id=id)
    else:
        form = ReviewForm()

    return render(request, 'store/add_review.html', {
        'form': form,
        'product': product,
    })


# --------------------------------------------------
# SELLER PROFILE
# --------------------------------------------------

def seller_profile(request, seller_id):

    User = get_user_model()

    seller = get_object_or_404(User, id=seller_id)

    seller_reviews = SellerReview.objects.filter(
        seller=seller
    ).select_related(
        'buyer',
        'order'
    ).order_by('-created_at')

    review_data = seller_reviews.aggregate(
        average=Avg('rating')
    )

    average_rating = review_data['average'] or 0

    context = {
        'seller': seller,
        'seller_reviews': seller_reviews,
        'average_rating': average_rating,
        'total_reviews': seller_reviews.count(),
    }

    return render(
        request,
        'store/seller_profile.html',
        context
    )


# --------------------------------------------------
# ADD SELLER REVIEW
# --------------------------------------------------

@login_required
def add_seller_review(request, seller_id, order_id):

    User = get_user_model()

    seller = get_object_or_404(User, id=seller_id)

    order = get_object_or_404(
        Order,
        id=order_id,
        buyer=request.user
    )

    if seller.id == request.user.id:
        messages.error(request, 'You cannot review yourself.')
        return redirect('seller_profile', seller_id=seller.id)

    purchased_from_seller = OrderItem.objects.filter(
        order=order,
        product__seller=seller
    ).exists()

    if not purchased_from_seller:
        messages.error(
            request,
            'You can review only sellers from your purchased orders.'
        )
        return redirect('seller_profile', seller_id=seller.id)

    if SellerReview.objects.filter(
        order=order,
        seller=seller
    ).exists():
        messages.error(
            request,
            'You have already reviewed this seller for this order.'
        )
        return redirect('seller_profile', seller_id=seller.id)

    if request.method == 'POST':

        rating = request.POST.get('rating')
        comment = request.POST.get('comment', '').strip()

        if rating not in ['1', '2', '3', '4', '5'] or not comment:
            messages.error(
                request,
                'Please select a rating and enter your feedback.'
            )
            return render(request, 'store/add_seller_review.html', {
                'seller': seller,
                'order': order,
            })

        SellerReview.objects.create(
            order=order,
            seller=seller,
            buyer=request.user,
            rating=int(rating),
            comment=comment
        )

        messages.success(
            request,
            'Seller review submitted successfully!'
        )

        return redirect('seller_profile', seller_id=seller.id)

    return render(request, 'store/add_seller_review.html', {
        'seller': seller,
        'order': order,
    })


# --------------------------------------------------
# ADD TO WISHLIST
# --------------------------------------------------

@login_required
@require_POST
def add_to_wishlist(request, id):
    product = get_object_or_404(Product, id=id)

    if product.seller_id == request.user.id:
        messages.error(request, 'You cannot wishlist your own product.')
        return redirect('product_detail', id=id)

    Wishlist.objects.get_or_create(
        user=request.user,
        product=product
    )

    messages.success(request, 'Product added to wishlist.')

    return redirect('my_wishlist')


# --------------------------------------------------
# MY WISHLIST
# --------------------------------------------------

@login_required
def my_wishlist(request):
    wishlist = Wishlist.objects.filter(
        user=request.user
    ).select_related('product').order_by('-created_at')

    return render(request, 'store/my_wishlist.html', {
        'wishlist': wishlist,
    })


# --------------------------------------------------
# REMOVE FROM WISHLIST
# --------------------------------------------------

@login_required
@require_POST
def remove_from_wishlist(request, id):
    wishlist_item = get_object_or_404(
        Wishlist,
        id=id,
        user=request.user
    )

    wishlist_item.delete()

    messages.success(request, 'Product removed from wishlist.')

    return redirect('my_wishlist')


# --------------------------------------------------
# MARK PRODUCT AS SOLD
# --------------------------------------------------

@login_required
@require_POST
def mark_product_sold(request, id):
    product = get_object_or_404(
        Product,
        id=id,
        seller=request.user
    )

    product.is_available = False
    product.save(update_fields=['is_available'])

    messages.success(request, 'Product marked as sold.')

    return redirect('my_products')


# --------------------------------------------------
# CHECKOUT
# --------------------------------------------------

@login_required
def checkout(request):
    cart = request.session.get('cart', {})

    if not cart:
        messages.error(request, 'Your cart is empty.')
        return redirect('view_cart')

    try:
        product_ids = [int(product_id) for product_id in cart.keys()]
    except (ValueError, TypeError):
        request.session['cart'] = {}
        messages.error(request, 'Your cart contains invalid items.')
        return redirect('view_cart')

    if not product_ids:
        return redirect('view_cart')

    if request.method == 'GET':
        products = []
        total = 0

        available_products = Product.objects.filter(
            id__in=product_ids,
            is_available=True
        )

        product_map = {
            product.id: product for product in available_products
        }

        for product_id in product_ids:
            product = product_map.get(product_id)

            if product is None:
                continue

            if product.seller_id == request.user.id:
                continue

            subtotal = product.price

            products.append({
                'product': product,
                'quantity': 1,
                'subtotal': subtotal,
            })

            total += subtotal

        if not products:
            messages.error(request, 'No available products to checkout.')
            return redirect('view_cart')

        return render(request, 'store/checkout.html', {
            'products': products,
            'total': total,
        })

    try:
        with transaction.atomic():

            locked_products = list(
                Product.objects.select_for_update().filter(
                    id__in=product_ids
                )
            )

            product_map = {
                product.id: product for product in locked_products
            }

            if len(product_map) != len(set(product_ids)):
                messages.error(
                    request,
                    'One or more products no longer exist.'
                )
                return redirect('view_cart')

            for product_id in product_ids:
                product = product_map[product_id]

                if not product.is_available:
                    messages.error(
                        request,
                        f'{product.name} is no longer available.'
                    )
                    return redirect('view_cart')

                if product.seller_id == request.user.id:
                    messages.error(
                        request,
                        'You cannot purchase your own product.'
                    )
                    return redirect('view_cart')

            total = sum(
                (product_map[product_id].price for product_id in product_ids),
                start=0
            )

            order = Order.objects.create(
                buyer=request.user,
                total_amount=total
            )

            for product_id in product_ids:
                product = product_map[product_id]

                OrderItem.objects.create(
                    order=order,
                    product=product,
                    quantity=1,
                    price=product.price
                )

                product.is_available = False
                product.save(update_fields=['is_available'])

        request.session['cart'] = {}
        request.session.modified = True

        return render(request, 'store/order_success.html', {
            'order': order,
        })

    except Exception:
        messages.error(
            request,
            'Something went wrong while placing your order. Please try again.'
        )
        return redirect('view_cart')


# --------------------------------------------------
# MY ORDERS
# --------------------------------------------------

@login_required
def my_orders(request):
    orders = Order.objects.filter(
        buyer=request.user
    ).prefetch_related(
        'items__product__seller'
    ).order_by('-created_at')

    for order in orders:

        items = list(order.items.all())

        for item in items:
            item.subtotal = item.price * item.quantity

        # Get unique sellers from this order
        sellers = {}

        for item in items:
            seller = item.product.seller
            sellers[seller.id] = seller

        # Find sellers already reviewed by this buyer for this order
        reviewed_seller_ids = set(
            SellerReview.objects.filter(
                order=order,
                seller_id__in=sellers.keys()
            ).values_list('seller_id', flat=True)
        )

        # Only show sellers who still need a review
        order.reviewable_sellers = [
            seller
            for seller_id, seller in sellers.items()
            if seller_id not in reviewed_seller_ids
            and seller_id != request.user.id
        ]

    return render(request, 'store/my_orders.html', {
        'orders': orders,
    })
