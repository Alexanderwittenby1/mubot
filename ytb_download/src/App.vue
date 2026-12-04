<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AppHeader from './components/partials/AppHeader.vue'
import LibraryPanel from './components/LibraryPanel.vue'
import PlaylistsPanel from './components/PlaylistsPanel.vue'
import {
  addPlaylistItem,
  control,
  createPlaylist,
  deletePlaylist,
  getLibrary,
  getMe,
  getPlaylists,
  getStatus,
  getVoiceChannels,
  loginUrl,
  logout,
  playPlaylist,
  queueLibrary,
  queueSong,
  removeLibrarySong,
  removePlaylistItem,
  removeSong,
  type LibrarySong,
  type MusicSession,
  type Playlist,
  type Song,
  type User,
  type VoiceChannel
} from './api'

type Tab = 'player' | 'library' | 'playlists'

const user = ref<User | null>(null)
const loading = ref(true)
const tab = ref<Tab>('player')
const library = ref<LibrarySong[]>([])
const playlists = ref<Playlist[]>([])
const channels = ref<VoiceChannel[]>([])
const selectedGuildId = ref('')
const session = ref<MusicSession | null>(null)
const url = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')

let pollTimer: number | undefined

const selectedChannel = computed(
  () => channels.value.find((channel) => channel.guildId === selectedGuildId.value) ?? null
)

const currentSong = computed(() => session.value?.currentSong ?? null)
const queue = computed(() => session.value?.queue ?? [])
const nextSong = computed(() => queue.value[0]?.title ?? '–')
const totalSongs = computed(() => queue.value.length + (currentSong.value ? 1 : 0))
const isPaused = computed(() => session.value?.isPaused ?? false)
const isPlaying = computed(() => session.value?.isPlaying ?? false)
const canPlay = computed(() => selectedGuildId.value !== '' && channels.value.length > 0)

const avatarUrl = computed(() => {
  if (!user.value) return ''
  if (!user.value.avatar) {
    return 'https://cdn.discordapp.com/embed/avatars/0.png'
  }

  return `https://cdn.discordapp.com/avatars/${user.value.id}/${user.value.avatar}.png?size=64`
})

function errorMessage(value: unknown) {
  return value instanceof Error ? value.message : 'Något gick fel.'
}

function clearMessages() {
  error.value = ''
  notice.value = ''
}

async function loadChannels() {
  channels.value = await getVoiceChannels()

  if (!channels.value.some((channel) => channel.guildId === selectedGuildId.value)) {
    selectedGuildId.value = channels.value[0]?.guildId ?? ''
  }

  await refreshStatus()
}

async function loadUser() {
  loading.value = true

  try {
    user.value = await getMe()

    if (user.value) {
      await loadChannels()
      await Promise.all([loadLibrary(), loadPlaylists()])
    }
  } catch (value) {
    error.value = errorMessage(value)
  } finally {
    loading.value = false
  }
}

async function loadLibrary() {
  library.value = await getLibrary()
}

async function loadPlaylists() {
  playlists.value = await getPlaylists()
}

async function refreshStatus() {
  if (!selectedGuildId.value) {
    session.value = null
    return
  }

  try {
    const data = await getStatus(selectedGuildId.value)
    session.value = data.session
  } catch {
    session.value = null
  }
}

function startPolling() {
  stopPolling()
  pollTimer = window.setInterval(() => {
    void refreshStatus()

    if (tab.value === 'library') {
      void loadLibrary()
    }
  }, 2000)
}

function stopPolling() {
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer)
    pollTimer = undefined
  }
}

async function addSong() {
  const value = url.value.trim()

  if (!value || !selectedGuildId.value) return

  busy.value = true
  clearMessages()

  try {
    const result = await queueSong(selectedGuildId.value, value)
    notice.value = result.message
    url.value = ''
    await refreshStatus()
  } catch (value) {
    error.value = errorMessage(value)
  } finally {
    busy.value = false
  }
}

async function runControl(action: 'skip' | 'pause' | 'resume' | 'stop') {
  if (!selectedGuildId.value) return

  busy.value = true
  clearMessages()

  try {
    await control(selectedGuildId.value, action)
    await refreshStatus()
  } catch (value) {
    error.value = errorMessage(value)
  } finally {
    busy.value = false
  }
}

async function remove(song: Song) {
  if (!selectedGuildId.value) return

  clearMessages()

  try {
    await removeSong(selectedGuildId.value, song.id)
    await refreshStatus()
  } catch (value) {
    error.value = errorMessage(value)
  }
}

async function playLibrarySong(song: LibrarySong) {
  if (!selectedGuildId.value) return

  busy.value = true
  clearMessages()

  try {
    const result = await queueLibrary(selectedGuildId.value, song.id)
    notice.value = result.message
    await refreshStatus()
  } catch (value) {
    error.value = errorMessage(value)
  } finally {
    busy.value = false
  }
}

async function deleteLibrarySong(song: LibrarySong) {
  clearMessages()

  try {
    await removeLibrarySong(song.id)
    await loadLibrary()
  } catch (value) {
    error.value = errorMessage(value)
  }
}

async function createNewPlaylist(name: string) {
  clearMessages()

  try {
    await createPlaylist(name)
    await loadPlaylists()
  } catch (value) {
    error.value = errorMessage(value)
  }
}

async function deletePlaylistById(id: string) {
  clearMessages()

  try {
    await deletePlaylist(id)
    await loadPlaylists()
  } catch (value) {
    error.value = errorMessage(value)
  }
}

async function addItemToPlaylist(
  playlistId: string,
  input: { url?: string; libraryId?: string }
) {
  clearMessages()

  try {
    await addPlaylistItem(playlistId, input)
    await loadPlaylists()
  } catch (value) {
    error.value = errorMessage(value)
  }
}

async function removePlaylistItemById(playlistId: string, itemId: string) {
  clearMessages()

  try {
    await removePlaylistItem(playlistId, itemId)
    await loadPlaylists()
  } catch (value) {
    error.value = errorMessage(value)
  }
}

async function playPlaylistById(id: string) {
  if (!selectedGuildId.value) return

  busy.value = true
  clearMessages()

  try {
    const result = await playPlaylist(selectedGuildId.value, id)
    notice.value = result.message
    await refreshStatus()
  } catch (value) {
    error.value = errorMessage(value)
  } finally {
    busy.value = false
  }
}

async function signOut() {
  clearMessages()

  try {
    await logout()
  } catch (value) {
    error.value = errorMessage(value)
  } finally {
    stopPolling()
    user.value = null
    session.value = null
    channels.value = []
    selectedGuildId.value = ''
    library.value = []
    playlists.value = []
    tab.value = 'player'
  }
}

function statusLabel(song: Song) {
  switch (song.status) {
    case 'downloading':
      return 'Laddar ner…'
    case 'ready':
      return 'Redo'
    case 'error':
      return song.error ?? 'Fel'
    default:
      return 'I kö'
  }
}

function formatDuration(seconds?: number) {
  if (!seconds) return ''

  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60

  return `${minutes}:${rest.toString().padStart(2, '0')}`
}

watch(selectedGuildId, () => {
  session.value = null
  void refreshStatus()
})

watch(tab, (value) => {
  if (value === 'library') {
    void loadLibrary()
  } else if (value === 'playlists') {
    void loadPlaylists()
  }
})

onMounted(async () => {
  await loadUser()
  startPolling()
})

onUnmounted(stopPolling)
</script>

<template>
  <div class="min-h-screen bg-gray-950 text-gray-100">
    <AppHeader
      :total-songs="totalSongs"
      :next-song="nextSong"
    />

    <main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <div v-if="loading" class="text-center text-gray-400">
        Laddar…
      </div>

      <template v-else-if="!user">
        <section class="rounded-2xl border border-gray-800 bg-gray-900 p-8 text-center">
          <h1 class="text-2xl font-bold">Discord Musik</h1>
          <p class="mt-2 text-sm text-gray-400">
            Logga in med Discord för att styra musiken.
          </p>
          <a
            :href="loginUrl"
            class="mt-6 inline-block rounded-lg bg-indigo-600 px-6 py-3 font-semibold hover:bg-indigo-500"
          >
            Logga in med Discord
          </a>
        </section>
      </template>

      <template v-else>
        <section class="flex items-center justify-between rounded-2xl border border-gray-800 bg-gray-900 p-4">
          <div class="flex items-center gap-3">
            <img
              :src="avatarUrl"
              alt=""
              class="h-10 w-10 rounded-full"
            >
            <div>
              <p class="font-semibold">{{ user.username }}</p>
              <p class="text-xs text-gray-400">Inloggad med Discord</p>
            </div>
          </div>
          <button
            class="rounded-lg border border-gray-700 px-3 py-1.5 text-sm hover:bg-gray-800"
            @click="signOut"
          >
            Logga ut
          </button>
        </section>

        <p
          v-if="error"
          class="rounded-lg border border-red-800 bg-red-950 px-4 py-2 text-sm text-red-300"
        >
          {{ error }}
        </p>

        <p
          v-if="notice"
          class="rounded-lg border border-green-800 bg-green-950 px-4 py-2 text-sm text-green-300"
        >
          {{ notice }}
        </p>

        <section
          v-if="channels.length === 0"
          class="rounded-2xl border border-yellow-800 bg-yellow-950/40 p-6 text-sm text-yellow-200"
        >
          Du är inte i en röstkanal. Gå med i en röstkanal på Discord och ladda
          om sidan.
        </section>

        <template v-else>
          <section class="rounded-2xl border border-gray-800 bg-gray-900 p-4">
            <label class="text-xs font-semibold uppercase tracking-wide text-gray-400">
              Röstkanal
            </label>
            <select
              v-model="selectedGuildId"
              class="mt-2 w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2"
            >
              <option
                v-for="channel in channels"
                :key="channel.guildId"
                :value="channel.guildId"
              >
                {{ channel.guildName }} — {{ channel.channelName }}
              </option>
            </select>
          </section>

          <nav class="flex gap-2 rounded-2xl border border-gray-800 bg-gray-900 p-2">
            <button
              class="flex-1 rounded-lg px-3 py-2 text-sm font-semibold"
              :class="tab === 'player' ? 'bg-indigo-600' : 'hover:bg-gray-800'"
              @click="tab = 'player'"
            >
              Spelare
            </button>
            <button
              class="flex-1 rounded-lg px-3 py-2 text-sm font-semibold"
              :class="tab === 'library' ? 'bg-indigo-600' : 'hover:bg-gray-800'"
              @click="tab = 'library'"
            >
              Bibliotek
            </button>
            <button
              class="flex-1 rounded-lg px-3 py-2 text-sm font-semibold"
              :class="tab === 'playlists' ? 'bg-indigo-600' : 'hover:bg-gray-800'"
              @click="tab = 'playlists'"
            >
              Spellistor
            </button>
          </nav>

          <template v-if="tab === 'player'">
          <section class="rounded-2xl border border-gray-800 bg-gray-900 p-4">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-gray-400">
              Spelas nu
            </h2>

            <div
              v-if="currentSong"
              class="mt-3 flex gap-4"
            >
              <img
                v-if="currentSong.thumbnail"
                :src="currentSong.thumbnail"
                alt=""
                class="h-16 w-16 rounded-lg object-cover"
              >
              <div class="min-w-0 flex-1">
                <p class="truncate font-semibold">
                  {{ currentSong.title }}
                </p>
                <p class="truncate text-sm text-gray-400">
                  {{ currentSong.artist }}
                  <span v-if="currentSong.duration">
                    · {{ formatDuration(currentSong.duration) }}
                  </span>
                </p>
                <p class="mt-1 text-xs text-gray-500">
                  {{ isPaused ? 'Pausad' : 'Spelar' }}
                </p>
              </div>
            </div>

            <p
              v-else
              class="mt-3 text-sm text-gray-500"
            >
              Ingen låt spelas just nu.
            </p>

            <div class="mt-4 flex flex-wrap gap-2">
              <button
                class="rounded-lg bg-yellow-600 px-3 py-1.5 text-sm font-semibold hover:bg-yellow-500 disabled:opacity-40"
                :disabled="!isPlaying || busy"
                @click="runControl(isPaused ? 'resume' : 'pause')"
              >
                {{ isPaused ? 'Återuppta' : 'Pausa' }}
              </button>
              <button
                class="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold hover:bg-indigo-500 disabled:opacity-40"
                :disabled="!isPlaying || busy"
                @click="runControl('skip')"
              >
                Hoppa över
              </button>
              <button
                class="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold hover:bg-red-600 disabled:opacity-40"
                :disabled="!isPlaying || busy"
                @click="runControl('stop')"
              >
                Stoppa
              </button>
            </div>
          </section>

          <section class="rounded-2xl border border-gray-800 bg-gray-900 p-4">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-gray-400">
              Lägg till låt
            </h2>
            <form
              class="mt-3 flex gap-2"
              @submit.prevent="addSong"
            >
              <input
                v-model="url"
                type="url"
                placeholder="https://www.youtube.com/watch?v=..."
                class="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm"
              >
              <button
                type="submit"
                class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold hover:bg-indigo-500 disabled:opacity-40"
                :disabled="busy || !url.trim()"
              >
                Köa
              </button>
            </form>
          </section>

          <section class="rounded-2xl border border-gray-800 bg-gray-900 p-4">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-gray-400">
              Kö ({{ queue.length }})
            </h2>

            <p
              v-if="queue.length === 0"
              class="mt-3 text-sm text-gray-500"
            >
              Kön är tom.
            </p>

            <ul class="mt-3 divide-y divide-gray-800">
              <li
                v-for="song in queue"
                :key="song.id"
                class="flex items-center gap-3 py-2"
              >
                <img
                  v-if="song.thumbnail"
                  :src="song.thumbnail"
                  alt=""
                  class="h-10 w-10 rounded object-cover"
                >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium">
                    {{ song.title }}
                  </p>
                  <p
                    class="truncate text-xs"
                    :class="song.status === 'error' ? 'text-red-400' : 'text-gray-500'"
                  >
                    {{ song.artist || statusLabel(song) }}
                    <span v-if="song.artist"> · {{ statusLabel(song) }}</span>
                  </p>
                </div>
                <button
                  class="rounded bg-gray-800 px-2 py-1 text-xs hover:bg-red-800"
                  @click="remove(song)"
                >
                  Ta bort
                </button>
              </li>
            </ul>
          </section>

          <p
            v-if="!selectedChannel"
            class="text-xs text-gray-500"
          >
            Välj en röstkanal ovan.
          </p>
          </template>

          <LibraryPanel
            v-else-if="tab === 'library'"
            :songs="library"
            :busy="busy"
            :can-play="canPlay"
            @play="playLibrarySong"
            @remove="deleteLibrarySong"
          />

          <PlaylistsPanel
            v-else
            :playlists="playlists"
            :library="library"
            :busy="busy"
            :can-play="canPlay"
            @create="createNewPlaylist"
            @remove="deletePlaylistById"
            @add-item="addItemToPlaylist"
            @remove-item="removePlaylistItemById"
            @play="playPlaylistById"
          />
        </template>
      </template>
    </main>
  </div>
</template>
