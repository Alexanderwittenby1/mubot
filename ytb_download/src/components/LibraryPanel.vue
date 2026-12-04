<script setup lang="ts">
import type { LibrarySong } from '../api'

defineProps<{
  songs: LibrarySong[]
  busy: boolean
  canPlay: boolean
}>()

const emit = defineEmits<{
  play: [song: LibrarySong]
  remove: [song: LibrarySong]
}>()

function formatDuration(seconds?: number) {
  if (!seconds) return ''

  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60

  return `${minutes}:${rest.toString().padStart(2, '0')}`
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('sv-SE')
}
</script>

<template>
  <section class="rounded-2xl border border-gray-800 bg-gray-900 p-4">
    <div class="flex items-center justify-between">
      <h2 class="text-sm font-semibold uppercase tracking-wide text-gray-400">
        Bibliotek ({{ songs.length }})
      </h2>
    </div>

    <p
      v-if="songs.length === 0"
      class="mt-3 text-sm text-gray-500"
    >
      Inga nedladdade låtar ännu. Köa en YouTube-länk först.
    </p>

    <ul class="mt-3 divide-y divide-gray-800">
      <li
        v-for="song in songs"
        :key="song.id"
        class="flex items-center gap-3 py-2"
      >
        <img
          v-if="song.thumbnail"
          :src="song.thumbnail"
          alt=""
          class="h-12 w-12 rounded object-cover"
        >
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">
            {{ song.title }}
          </p>
          <p class="truncate text-xs text-gray-500">
            <span v-if="song.artist">{{ song.artist }}</span>
            <span v-if="song.duration"> · {{ formatDuration(song.duration) }}</span>
            <span class="text-gray-600"> · {{ formatDate(song.downloadedAt) }}</span>
          </p>
        </div>
        <div class="flex gap-2">
          <button
            class="rounded bg-green-700 px-2 py-1 text-xs hover:bg-green-600 disabled:opacity-40"
            :disabled="busy || !canPlay"
            @click="emit('play', song)"
          >
            Köa
          </button>
          <button
            class="rounded bg-gray-800 px-2 py-1 text-xs hover:bg-red-800 disabled:opacity-40"
            :disabled="busy"
            @click="emit('remove', song)"
          >
            Ta bort
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
