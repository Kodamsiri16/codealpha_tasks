
from django.urls import path
from . import views

urlpatterns = [
    path('', views.home, name='home'),
    path('explore/', views.explore, name='explore'),

    path('register/', views.register, name='register'),
    path('login/', views.user_login, name='login'),
    path('logout/', views.user_logout, name='logout'),

    path('profile/', views.profile, name='profile'),
    path('student/<str:username>/', views.student_profile, name='student_profile'),
    path('edit-profile/', views.edit_profile, name='edit_profile'),

    path('create-post/', views.create_post, name='create_post'),
    path('edit-post/<int:post_id>/', views.edit_post, name='edit_post'),
    path('delete-post/<int:post_id>/', views.delete_post, name='delete_post'),
    path('like-post/<int:post_id>/', views.like_post, name='like_post'),
    path('save-post/<int:post_id>/', views.save_post, name='save_post'),
    path('saved-posts/', views.saved_posts, name='saved_posts'),
    path('report-post/<int:post_id>/', views.report_post, name='report_post'),

    path('follow/<int:user_id>/', views.follow_user, name='follow_user'),
    path('unfollow/<int:user_id>/', views.unfollow_user, name='unfollow_user'),
    path('add-comment/<int:post_id>/', views.add_comment, name='add_comment'),

    path('network/', views.network, name='network'),

    path('notifications/', views.notifications_view, name='notifications'),
    path('notifications/read/', views.mark_notifications_read, name='mark_notifications_read'),
    path('notifications/live/', views.live_notifications, name='live_notifications'),

    path('messages/', views.messages_view, name='messages'),
    path('chat/<str:username>/', views.chat_view, name='chat'),
    path('delete-message/<int:message_id>/', views.delete_message, name='delete_message'),

    path('typing/<str:username>/', views.update_typing_status, name='update_typing_status'),
    path('check-typing/<str:username>/', views.check_typing_status, name='check_typing_status'),

    path('block/<int:user_id>/', views.block_user, name='block_user'),
    path('unblock/<int:user_id>/', views.unblock_user, name='unblock_user'),
]
