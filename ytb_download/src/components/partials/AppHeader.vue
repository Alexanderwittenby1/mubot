<script setup lang="ts">
defineProps<{
  totalSongs: number
  nextSong: string
}>()
</script>

<template>
  <header class="sticky top-0 z-10 w-full overflow-hidden border-b border-gray-800 bg-black text-white">
    <div class="marquee">
      <div class="marquee-content">
        <div class="marquee-group">
          <p class="font-semibold">Discord Musik</p>
          <p>Låtar i kön: {{ totalSongs }}</p>
          <p>Nästa låt: {{ nextSong }}</p>
        </div>

        <div
          class="marquee-group"
          aria-hidden="true"
        >
          <p class="font-semibold">Discord Musik</p>
          <p>Låtar i kön: {{ totalSongs }}</p>
          <p>Nästa låt: {{ nextSong }}</p>
        </div>
      </div>
    </div>
  </header>
</template>
