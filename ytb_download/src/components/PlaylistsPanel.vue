<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { LibrarySong, Playlist } from '../api'

const props = defineProps<{
  playlists: Playlist[]
  library: LibrarySong[]
  busy: boolean
  canPlay: boolean
}>()

const emit = defineEmits<{
  create: [name: string]
  remove: [id: string]
  addItem: [playlistId: string, input: { url?: string; libraryId?: string }]
  removeItem: [playlistId: string, itemId: string]
  play: [id: string]
}>()

const selectedId = ref('')
const newName = ref('')
const newUrl = ref('')
const newLibraryId = ref('')

const selected = computed(
  () => props.playlists.find((playlist) => playlist.id === selectedId.value) ?? null
)

watch(
  () => props.playlists,
  (playlists) => {
    if (!playlists.some((playlist) => playlist.id === selectedId.value)) {
      selectedId.value = playlists[0]?.id ?? ''
    }
  },
  { immediate: true }
)

function create() {
  const name = newName.value.trim()

  if (!name) return

  emit('create', name)
  newName.value = ''
}

function addUrl() {
  const url = newUrl.value.trim()

  if (!url || !selected.value) return

  emit('addItem', selected.value.id, { url })
  newUrl.value = ''
}

function addLibrary() {
  if (!newLibraryId.value || !selected.value) return

  emit('addItem', selected.value.id, { libraryId: newLibraryId.value })
  newLibraryId.value = ''
}

function formatDuration(seconds?: number) {
  if (!seconds) return ''

  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60

  return `${minutes}:${rest.toString().padStart(2, '0')}`
}
</script>

<template>
  <section class="rounded-2xl border border-gray-800 bg-gray-900 p-4">
    <h2 class="text-sm font-semibold uppercase tracking-wide text-gray-400">
      Spellistor ({{ playlists.length }})
    </h2>

    <form
      class="mt-3 flex gap-2"
      @submit.prevent="create"
    >
      <input
        v-model="newName"
        placeholder="Ny spellista…"
        maxlength="100"
        class="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm"
      >
      <button
        type="submit"
        class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold hover:bg-indigo-500 disabled:opacity-40"
        :disabled="busy || !newName.trim()"
      >
        Skapa
      </button>
    </form>

    <p
      v-if="playlists.length === 0"
      class="mt-4 text-sm text-gray-500"
    >
      Inga spellistor ännu.
    </p>

    <div class="mt-4 flex flex-wrap gap-2">
      <button
        v-for="playlist in playlists"
        :key="playlist.id"
        class="rounded-lg border px-3 py-1.5 text-sm"
        :class="playlist.id === selectedId ? 'border-indigo-500 bg-indigo-950' : 'border-gray-700 hover:bg-gray-800'"
        @click="selectedId = playlist.id"
      >
        {{ playlist.name }}
        <span class="text-xs text-gray-400">({{ playlist.items.length }})</span>
      </button>
    </div>

    <div
      v-if="selected"
      class="mt-4 rounded-xl border border-gray-800 bg-gray-950/60 p-3"
    >
      <div class="flex items-center justify-between gap-2">
        <h3 class="truncate font-semibold">
          {{ selected.name }}
        </h3>
        <div class="flex gap-2">
          <button
            class="rounded bg-green-700 px-3 py-1.5 text-xs font-semibold hover:bg-green-600 disabled:opacity-40"
            :disabled="busy || !canPlay || selected.items.length === 0"
            @click="emit('play', selected.id)"
          >
            Spela hela
          </button>
          <button
            class="rounded bg-red-800 px-3 py-1.5 text-xs font-semibold hover:bg-red-700 disabled:opacity-40"
            :disabled="busy"
            @click="emit('remove', selected.id)"
          >
            Ta bort
          </button>
        </div>
      </div>

      <ul
        v-if="selected.items.length > 0"
        class="mt-3 divide-y divide-gray-800"
      >
        <li
          v-for="(item, index) in selected.items"
          :key="item.id"
          class="flex items-center gap-3 py-2"
        >
          <span class="w-5 text-xs text-gray-500">{{ index + 1 }}</span>
          <img
            v-if="item.thumbnail"
            :src="item.thumbnail"
            alt=""
            class="h-9 w-9 rounded object-cover"
          >
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm">
              {{ item.title }}
            </p>
            <p class="truncate text-xs text-gray-500">
              <span v-if="item.artist">{{ item.artist }}</span>
              <span v-if="item.duration"> · {{ formatDuration(item.duration) }}</span>
            </p>
          </div>
          <button
            class="rounded bg-gray-800 px-2 py-1 text-xs hover:bg-red-800 disabled:opacity-40"
            :disabled="busy"
            @click="emit('removeItem', selected.id, item.id)"
          >
            Ta bort
          </button>
        </li>
      </ul>

      <p
        v-else
        class="mt-3 text-sm text-gray-500"
      >
        Spellistan är tom.
      </p>

      <div class="mt-3 grid gap-2 sm:grid-cols-2">
        <form
          class="flex gap-2"
          @submit.prevent="addUrl"
        >
          <input
            v-model="newUrl"
            type="url"
            placeholder="YouTube-länk…"
            class="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs"
          >
          <button
            type="submit"
            class="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold hover:bg-indigo-500 disabled:opacity-40"
            :disabled="busy || !newUrl.trim()"
          >
            Lägg till
          </button>
        </form>

        <form
          v-if="library.length > 0"
          class="flex gap-2"
          @submit.prevent="addLibrary"
        >
          <select
            v-model="newLibraryId"
            class="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs"
          >
            <option value="">Välj från bibliotek…</option>
            <option
              v-for="song in library"
              :key="song.id"
              :value="song.id"
            >
              {{ song.title }}
            </option>
          </select>
          <button
            type="submit"
            class="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold hover:bg-indigo-500 disabled:opacity-40"
            :disabled="busy || !newLibraryId"
          >
            Lägg till
          </button>
        </form>
      </div>
    </div>
  </section>
</template>
