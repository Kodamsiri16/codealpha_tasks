
from django import forms
from .models import Product, Review


class ProductForm(forms.ModelForm):

    class Meta:
        model = Product
        fields = [
            'name',
            'description',
            'price',
            'category',
            'condition',
            'image'
        ]

    def clean_name(self):
        name = self.cleaned_data.get('name', '').strip()

        if not name:
            raise forms.ValidationError(
                "Product name cannot be empty."
            )

        return name

    def clean_description(self):
        description = self.cleaned_data.get('description', '').strip()

        if not description:
            raise forms.ValidationError(
                "Product description cannot be empty."
            )

        return description

    def clean_price(self):
        price = self.cleaned_data.get('price')

        if price is None or price <= 0:
            raise forms.ValidationError(
                "Product price must be greater than zero."
            )

        return price


class ReviewForm(forms.ModelForm):

    class Meta:
        model = Review
        fields = ['rating', 'comment']

    def clean_comment(self):
        comment = self.cleaned_data.get('comment', '').strip()

        if not comment:
            raise forms.ValidationError(
                "Review comment cannot be empty."
            )

        return comment
