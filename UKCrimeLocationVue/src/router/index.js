import { createRouter, createWebHistory } from "vue-router";
//创建跳转

const CitySelect = () => import("../pages/CitySelect.vue");
const CityMap = () => import("../pages/CityMap.vue");

// 创建路由

export default createRouter({
  history: createWebHistory(),
  routes: [
    // 规则
    { path: "/", name: "home", component: CitySelect }, //首页
    { path: "/city/:slug", name: "city", component: CityMap, props: true }, //城市页并启动地图
  ],
});
