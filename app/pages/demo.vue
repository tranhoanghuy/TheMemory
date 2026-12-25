<script setup lang="ts">
import { memories, people, reel } from '~/data/reel'
</script>

<template>
  <TableSpace :items="memories" :title="reel.title" :subtitle="`${reel.reason}, ${memories.length} tấm`" store-key="demo" :names="people">
    <template #top>
      <NuxtLink to="/login" class="btn main">Mở kho<span class="rest">&nbsp;của hai đứa</span></NuxtLink>
    </template>
  </TableSpace>
</template>

<style scoped>
/* Màn hẹp còn phải chứa Danh sách và Tùy chọn trên cùng hàng */
@media (max-width: 420px) { .rest { display: none; } }
</style>
