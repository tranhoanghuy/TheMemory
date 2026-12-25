<script setup lang="ts">
import { memories, people, reel } from '~/data/reel'
</script>

<template>
  <TableSpace :items="memories" :title="reel.title" :subtitle="`${reel.reason}, ${memories.length} tấm`" store-key="demo" :names="people" />
</template>
