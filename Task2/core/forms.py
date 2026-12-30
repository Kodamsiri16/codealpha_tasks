
from django import forms
from .models import StudentProfile, Post


class StudentProfileForm(forms.ModelForm):

    email = forms.EmailField(
        required=False,
        widget=forms.EmailInput(attrs={
            'placeholder': 'Enter your email address'
        })
    )

    class Meta:
        model = StudentProfile
        fields = [
            'bio',
            'college',
            'department',
            'skills',
            'interests',
            'profile_photo'
        ]

        widgets = {
            'bio': forms.Textarea(attrs={
                'placeholder': 'Tell us about yourself...',
                'rows': 3
            }),
            'college': forms.TextInput(attrs={
                'placeholder': 'Enter your college name'
            }),
            'department': forms.TextInput(attrs={
                'placeholder': 'Example: Computer Science'
            }),
            'skills': forms.TextInput(attrs={
                'placeholder': 'Example: Python, HTML, CSS'
            }),
            'interests': forms.TextInput(attrs={
                'placeholder': 'Example: AI, Web Development'
            }),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        if self.instance and self.instance.user_id:
            self.fields['email'].initial = self.instance.user.email

    def save(self, commit=True):
        profile = super().save(commit=commit)

        if commit:
            profile.user.email = self.cleaned_data['email']
            profile.user.save(update_fields=['email'])

        return profile


class PostForm(forms.ModelForm):

    class Meta:
        model = Post
        fields = ['content']

        widgets = {
            'content': forms.Textarea(attrs={
                'placeholder': 'What have you been learning lately?',
                'rows': 3,
                'maxlength': 1000
            })
        }
