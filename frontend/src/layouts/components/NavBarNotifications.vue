<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useStore } from 'vuex'
import { useRouter } from 'vue-router'

const store = useStore()
const router = useRouter()
const showAll = ref(false)

// Secara default tampilkan notifikasi yang belum dibaca (!n.isSeen), kecuali user klik "Lihat Semua" (FR-24)
const notifications = computed(() => {
  const list = store.state.notification?.notifications || []

  return showAll.value ? list : list.filter(n => !n.isSeen)
})

const unreadCount = computed(() => store.state.notification?.unread_count ?? 0)

let pollTimer = null

const fetchNotifications = () => {
  const token = localStorage.getItem('App-Token')
  if (token) {
    store.dispatch('notification/GetNotifications', { unread_only: !showAll.value })
  }
}

onMounted(() => {
  fetchNotifications()

  // Polling pembaruan notifikasi berkala setiap 30 detik
  pollTimer = setInterval(fetchNotifications, 30000)
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
  }
})

const removeNotification = notificationId => {
  store.dispatch('notification/RemoveNotification', notificationId)
}

const markRead = notificationIds => {
  if (Array.isArray(notificationIds)) {
    if (notificationIds.length > 0 && notificationIds.length === notifications.value.length) {
      store.dispatch('notification/MarkAllRead')
    } else {
      notificationIds.forEach(id => {
        store.dispatch('notification/MarkRead', id)
      })
    }
  } else if (notificationIds) {
    store.dispatch('notification/MarkRead', notificationIds)
  }
}

const markUnRead = notificationIds => {
  if (Array.isArray(notificationIds)) {
    notificationIds.forEach(id => {
      store.dispatch('notification/MarkUnread', id)
    })
  } else if (notificationIds) {
    store.dispatch('notification/MarkUnread', notificationIds)
  }
}

const handleNotificationClick = notification => {
  if (!notification.isSeen) {
    store.dispatch('notification/MarkRead', notification.id)
  }

  if (notification.link) {
    router.push(notification.link).catch(() => {})
  }
}

const toggleViewAll = () => {
  showAll.value = !showAll.value
  fetchNotifications()
}
</script>

<template>
  <Notifications
    :notifications="notifications"
    :unread-count="unreadCount"
    :view-all-label="showAll ? 'Tampilkan Belum Dibaca' : 'Lihat Semua Notifikasi'"
    @remove="removeNotification"
    @read="markRead"
    @unread="markUnRead"
    @click:notification="handleNotificationClick"
    @click:view-all="toggleViewAll"
  />
</template>
