<template>
  <div>
    <div class="app-title-wrap">
      <h1 class="app-title">UK Crime Location Map</h1>
    </div>
    <router-view></router-view>
  </div>
</template>

<script setup></script>

<style>
.app-title {
  font-size: 50px;

  font-weight: 600;
  color: #ffffff;
  margin: 0 auto;
  text-align: center;
}


.app-title-wrap {
  padding: 16px;
  background: #92b5ff94;
}
</style>