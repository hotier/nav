<template>
  <UApp>
    <NuxtLayout>
      <!-- 页面切换过渡：见 main.css 的 .page-* 类，位移 6px + 淡入，180ms -->
      <NuxtPage :transition="{ name: 'page', mode: 'out-in' }" />
    </NuxtLayout>
  </UApp>
</template>
