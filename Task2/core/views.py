
from datetime import timedelta

from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth import login, logout
from django.contrib.auth.models import User
from django.contrib.auth.forms import UserCreationForm, AuthenticationForm
from django.contrib.auth.decorators import login_required
from django.db.models import Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_POST
from django.utils.http import url_has_allowed_host_and_scheme

from .models import (
    StudentProfile, Post, PostLike, SavedPost, Follow,
    Comment, Message, Block, TypingStatus,
    Notification, PostReport
)
from .forms import StudentProfileForm, PostForm


# ==============================
# NOTIFICATIONS
# ==============================

def create_notification(recipient, actor, notification_type, message, post=None):
    if recipient and actor and recipient != actor:
        Notification.objects.create(
            recipient=recipient,
            actor=actor,
            notification_type=notification_type,
            message=message,
            post=post
        )


# ==============================
# SAFE REDIRECT
# ==============================

def safe_next(request, fallback='home'):
    next_url = request.POST.get('next', '')

    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure()
    ):
        return redirect(next_url)

    return redirect(fallback)


# ==============================
# HOME
# ==============================

def home(request):
    profile = None
    liked_post_ids = []
    following_ids = []
    saved_post_ids = []
    unread_count = 0
    latest_notification_id = 0

    if request.user.is_authenticated:
        profile, created = StudentProfile.objects.get_or_create(
            user=request.user
        )

        liked_post_ids = list(
            PostLike.objects.filter(
                user=request.user
            ).values_list('post_id', flat=True)
        )

        following_ids = list(
            Follow.objects.filter(
                follower=request.user
            ).values_list('following_id', flat=True)
        )

        saved_post_ids = list(
            SavedPost.objects.filter(
                user=request.user
            ).values_list('post_id', flat=True)
        )

        unread_count = Notification.objects.filter(
            recipient=request.user,
            is_read=False
        ).count()

        latest_notification_id = (
            Notification.objects.filter(
                recipient=request.user
            ).order_by('-id').values_list(
                'id', flat=True
            ).first() or 0
        )

    posts = Post.objects.select_related(
        'author'
    ).prefetch_related(
        'likes', 'comments', 'comments__user'
    ).order_by('-created_at')

    students = User.objects.exclude(
        id=request.user.id
    ) if request.user.is_authenticated else User.objects.all()

    return render(request, 'core/home.html', {
        'profile': profile,
        'posts': posts,
        'post_form': PostForm(),
        'liked_post_ids': liked_post_ids,
        'following_ids': following_ids,
        'saved_post_ids': saved_post_ids,
        'students': students,
        'unread_count': unread_count,
        'latest_notification_id': latest_notification_id,
    })


# ==============================
# CREATE POST
# ==============================

@login_required
@require_POST
def create_post(request):
    form = PostForm(request.POST)

    if form.is_valid():
        post = form.save(commit=False)
        post.author = request.user
        post.save()

    return redirect('home')


# ==============================
# EDIT POST
# ==============================

@login_required
def edit_post(request, post_id):
    post = get_object_or_404(
        Post,
        id=post_id,
        author=request.user
    )

    if request.method == 'POST':
        form = PostForm(request.POST, instance=post)

        if form.is_valid():
            form.save()
            return redirect('home')
    else:
        form = PostForm(instance=post)

    return render(request, 'core/edit_post.html', {
        'form': form,
        'post': post
    })


# ==============================
# DELETE POST
# ==============================

@login_required
@require_POST
def delete_post(request, post_id):
    post = get_object_or_404(
        Post,
        id=post_id,
        author=request.user
    )

    post.delete()

    return safe_next(request)


# ==============================
# LIKE POST
# ==============================

@login_required
@require_POST
def like_post(request, post_id):
    post = get_object_or_404(Post, id=post_id)

    like, created = PostLike.objects.get_or_create(
        user=request.user,
        post=post
    )

    if created:
        create_notification(
            post.author,
            request.user,
            'like',
            f"{request.user.username} liked your post.",
            post
        )
    else:
        like.delete()

    return safe_next(request)


# ==============================
# SAVE POST
# ==============================

@login_required
@require_POST
def save_post(request, post_id):
    post = get_object_or_404(Post, id=post_id)

    saved_post, created = SavedPost.objects.get_or_create(
        user=request.user,
        post=post
    )

    if not created:
        saved_post.delete()

    return safe_next(request)


@login_required
def saved_posts(request):
    saved_posts_list = SavedPost.objects.filter(
        user=request.user
    ).select_related(
        'post', 'post__author'
    ).prefetch_related(
        'post__likes', 'post__comments', 'post__comments__user'
    )

    saved_post_ids = list(
        saved_posts_list.values_list('post_id', flat=True)
    )

    return render(request, 'core/saved_posts.html', {
        'saved_posts': saved_posts_list,
        'saved_post_ids': saved_post_ids
    })


# ==============================
# FOLLOW / UNFOLLOW
# ==============================

@login_required
@require_POST
def follow_user(request, user_id):
    target_user = get_object_or_404(User, id=user_id)

    if target_user != request.user:
        follow, created = Follow.objects.get_or_create(
            follower=request.user,
            following=target_user
        )

        if created:
            create_notification(
                target_user,
                request.user,
                'follow',
                f"{request.user.username} started following you."
            )

    return safe_next(request)


@login_required
@require_POST
def unfollow_user(request, user_id):
    target_user = get_object_or_404(User, id=user_id)

    if target_user != request.user:
        Follow.objects.filter(
            follower=request.user,
            following=target_user
        ).delete()

    return safe_next(request)


# ==============================
# PROFILE
# ==============================

@login_required
def profile(request):
    profile, created = StudentProfile.objects.get_or_create(
        user=request.user
    )

    return render(request, 'core/profile.html', {
        'profile': profile
    })


def register(request):
    if request.method == 'POST':
        form = UserCreationForm(request.POST)

        if form.is_valid():
            user = form.save()
            login(request, user)
            return redirect('home')
    else:
        form = UserCreationForm()

    return render(request, 'core/register.html', {
        'form': form
    })


def user_login(request):
    if request.method == 'POST':
        form = AuthenticationForm(
            request,
            data=request.POST
        )

        if form.is_valid():
            login(request, form.get_user())
            return redirect('home')
    else:
        form = AuthenticationForm()

    return render(request, 'core/login.html', {
        'form': form
    })


# SECURITY FIX: Logout only through POST request
@login_required
@require_POST
def user_logout(request):
    logout(request)
    return redirect('login')


@login_required
def edit_profile(request):
    profile, created = StudentProfile.objects.get_or_create(
        user=request.user
    )

    if request.method == 'POST':
        form = StudentProfileForm(
            request.POST,
            request.FILES,
            instance=profile
        )

        if form.is_valid():
            form.save()
            return redirect('profile')
    else:
        form = StudentProfileForm(instance=profile)

    return render(request, 'core/edit_profile.html', {
        'form': form,
        'profile': profile
    })


# ==============================
# COMMENTS
# ==============================

@login_required
@require_POST
def add_comment(request, post_id):
    post = get_object_or_404(Post, id=post_id)
    content = request.POST.get('content', '').strip()

    if content:
        Comment.objects.create(
            user=request.user,
            post=post,
            content=content
        )

        create_notification(
            post.author,
            request.user,
            'comment',
            f"{request.user.username} commented on your post.",
            post
        )

    return safe_next(request)


# ==============================
# STUDENT PROFILE
# ==============================

@login_required
def student_profile(request, username):
    student = get_object_or_404(
        User,
        username=username
    )

    profile, created = StudentProfile.objects.get_or_create(
        user=student
    )

    posts = Post.objects.filter(
        author=student
    ).order_by('-created_at')

    is_blocked_by_me = False
    is_blocked_by_them = False

    if request.user != student:
        is_blocked_by_me = Block.objects.filter(
            blocker=request.user,
            blocked=student
        ).exists()

        is_blocked_by_them = Block.objects.filter(
            blocker=student,
            blocked=request.user
        ).exists()

    return render(request, 'core/student_profile.html', {
        'student': student,
        'profile': profile,
        'posts': posts,
        'is_blocked_by_me': is_blocked_by_me,
        'is_blocked_by_them': is_blocked_by_them
    })


# ==============================
# EXPLORE
# ==============================

@login_required
def explore(request):
    query = request.GET.get('q', '').strip()

    students = User.objects.exclude(
        id=request.user.id
    ).select_related('student_profile')

    if query:
        students = students.filter(
            Q(username__icontains=query) |
            Q(student_profile__skills__icontains=query) |
            Q(student_profile__interests__icontains=query)
        )

    following_ids = list(
        Follow.objects.filter(
            follower=request.user
        ).values_list('following_id', flat=True)
    )

    return render(request, 'core/explore.html', {
        'students': students,
        'query': query,
        'following_ids': following_ids
    })


# ==============================
# NETWORK
# ==============================

@login_required
def network(request):
    following = User.objects.filter(
        followers__follower=request.user
    ).select_related('student_profile')

    followers = User.objects.filter(
        following__following=request.user
    ).select_related('student_profile')

    return render(request, 'core/network.html', {
        'following': following,
        'followers': followers
    })


# ==============================
# NOTIFICATIONS PAGE
# ==============================

@login_required
def notifications_view(request):
    notifications = Notification.objects.filter(
        recipient=request.user
    ).select_related(
        'actor', 'post'
    )

    unread_count = notifications.filter(
        is_read=False
    ).count()

    return render(request, 'core/notifications.html', {
        'notifications': notifications,
        'unread_count': unread_count
    })


@login_required
@require_POST
def mark_notifications_read(request):
    Notification.objects.filter(
        recipient=request.user,
        is_read=False
    ).update(is_read=True)

    return redirect('notifications')


# ==============================
# LIVE NOTIFICATIONS API
# ==============================

@login_required
def live_notifications(request):
    try:
        after_id = int(request.GET.get('after', 0))
    except (TypeError, ValueError):
        after_id = 0

    new_notifications = Notification.objects.filter(
        recipient=request.user,
        id__gt=after_id
    ).select_related(
        'actor'
    ).order_by('id')[:20]

    data = []

    for notification in new_notifications:
        data.append({
            'id': notification.id,
            'message': notification.message,
            'actor': (
                notification.actor.username
                if notification.actor else 'Someone'
            ),
            'type': notification.notification_type,
        })

    unread_count = Notification.objects.filter(
        recipient=request.user,
        is_read=False
    ).count()

    return JsonResponse({
        'notifications': data,
        'unread_count': unread_count
    })


# ==============================
# REPORT POST
# ==============================

@login_required
@require_POST
def report_post(request, post_id):
    post = get_object_or_404(Post, id=post_id)

    if post.author == request.user:
        return safe_next(request)

    reason = request.POST.get('reason', 'other')
    allowed_reasons = dict(PostReport.REASONS)

    if reason not in allowed_reasons:
        reason = 'other'

    details = request.POST.get(
        'details', ''
    ).strip()[:500]

    PostReport.objects.get_or_create(
        reporter=request.user,
        post=post,
        defaults={
            'reason': reason,
            'details': details
        }
    )

    return safe_next(request)


# ==============================
# MESSAGES
# ==============================

@login_required
def messages_view(request):
    messages = Message.objects.filter(
        Q(sender=request.user) |
        Q(receiver=request.user)
    ).select_related(
        'sender', 'receiver'
    ).order_by('-created_at')

    conversations = {}

    for message in messages:
        other_user = (
            message.receiver
            if message.sender_id == request.user.id
            else message.sender
        )

        if other_user.id not in conversations:
            unread_count = Message.objects.filter(
                sender=other_user,
                receiver=request.user,
                is_read=False
            ).count()

            conversations[other_user.id] = {
                'user': other_user,
                'last_message': message,
                'unread_count': unread_count,
                'last_message_time': message.created_at
            }

    return render(request, 'core/messages.html', {
        'conversations': conversations.values()
    })


@login_required
def chat_view(request, username):
    other_user = get_object_or_404(
        User,
        username=username
    )

    if other_user == request.user:
        return redirect('messages')

    is_blocked = Block.objects.filter(
        Q(blocker=request.user, blocked=other_user) |
        Q(blocker=other_user, blocked=request.user)
    ).exists()

    if is_blocked:
        return render(request, 'core/chat.html', {
            'other_user': other_user,
            'chat_messages': [],
            'is_blocked': True
        })

    if request.method == 'POST':
        content = request.POST.get(
            'content', ''
        ).strip()

        if content:
            Message.objects.create(
                sender=request.user,
                receiver=other_user,
                content=content
            )

        return redirect(
            'chat',
            username=other_user.username
        )

    Message.objects.filter(
        sender=other_user,
        receiver=request.user,
        is_read=False
    ).update(is_read=True)

    chat_messages = Message.objects.filter(
        Q(sender=request.user, receiver=other_user) |
        Q(sender=other_user, receiver=request.user)
    ).select_related(
        'sender', 'receiver'
    ).order_by('created_at')

    return render(request, 'core/chat.html', {
        'other_user': other_user,
        'chat_messages': chat_messages,
        'is_blocked': False
    })


@login_required
@require_POST
def delete_message(request, message_id):
    message = get_object_or_404(
        Message,
        id=message_id,
        sender=request.user
    )

    other_username = message.receiver.username
    message.delete()

    return redirect(
        'chat',
        username=other_username
    )


# ==============================
# TYPING INDICATOR
# ==============================

@login_required
@require_POST
def update_typing_status(request, username):
    other_user = get_object_or_404(
        User,
        username=username
    )

    if other_user == request.user:
        return JsonResponse(
            {'error': 'Invalid recipient'},
            status=400
        )

    is_blocked = Block.objects.filter(
        Q(blocker=request.user, blocked=other_user) |
        Q(blocker=other_user, blocked=request.user)
    ).exists()

    if is_blocked:
        return JsonResponse(
            {'error': 'Messaging unavailable'},
            status=403
        )

    is_typing = request.POST.get(
        'is_typing'
    ) == 'true'

    if is_typing:
        TypingStatus.objects.update_or_create(
            user=request.user,
            recipient=other_user
        )
    else:
        TypingStatus.objects.filter(
            user=request.user,
            recipient=other_user
        ).delete()

    return JsonResponse({'success': True})


@login_required
def check_typing_status(request, username):
    other_user = get_object_or_404(
        User,
        username=username
    )

    if other_user == request.user:
        return JsonResponse({'typing': False})

    is_blocked = Block.objects.filter(
        Q(blocker=request.user, blocked=other_user) |
        Q(blocker=other_user, blocked=request.user)
    ).exists()

    if is_blocked:
        return JsonResponse({'typing': False})

    cutoff = timezone.now() - timedelta(seconds=5)

    typing = TypingStatus.objects.filter(
        user=other_user,
        recipient=request.user,
        updated_at__gte=cutoff
    ).exists()

    return JsonResponse({'typing': typing})


# ==============================
# BLOCK / UNBLOCK
# ==============================

@login_required
@require_POST
def block_user(request, user_id):
    blocked_user = get_object_or_404(
        User,
        id=user_id
    )

    if blocked_user != request.user:
        Block.objects.get_or_create(
            blocker=request.user,
            blocked=blocked_user
        )

    return redirect(
        'student_profile',
        username=blocked_user.username
    )


@login_required
@require_POST
def unblock_user(request, user_id):
    blocked_user = get_object_or_404(
        User,
        id=user_id
    )

    Block.objects.filter(
        blocker=request.user,
        blocked=blocked_user
    ).delete()

    return redirect(
        'student_profile',
        username=blocked_user.username
    )
