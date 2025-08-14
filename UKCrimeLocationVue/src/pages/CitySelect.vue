<template>

    <div class="select-wrap">
        <h1>Select Area</h1>

        <el-input v-model="keyword" placeholder="Search police force..." clearable
            style="max-width: 390px;height: 40px; margin: 8px 0 16px;" />

        <el-space wrap size="default">
            <el-button v-for="force in filteredForces" :key="force.name" class="force-btn" type="primary" plain
                size="small" @click="go(force.name)">
                {{ force.name }}
            </el-button>
        </el-space>

        <div class="about-card">
            <h2>About</h2>
            <p>
                下载后请先安装nodejs，进入前端UKCrimeLocationVue文件夹，执行npm install，然后执行npm run dev，后端是backend，执行npm i,node server.js.
                <br>
                The main data sources for this project are Police UK and https://geoportal.statistics.gov.uk/.
                This is my first time independently completing a full-stack project. Although it is a small-scale
                project, it marks a significant step forward for me. I went from being confused at the start—unsure
                about the logic behind these functions and codes—to eventually having moments of clarity and gaining
                substantial growth.
                <br>
                Through this project, I learned a great deal in one go, including Vue, OOP, debouncing, HTTP, fetch,
                cross-origin requests, and the integrated application of the three core front-end technologies, greatly
                enhancing my understanding of a complete framework. For someone without a formal computer science
                background, this was a huge improvement.
                <br>
                The main function of this online map is to retrieve the exact crime coordinates for different regions
                across England. By calling police APIs and using geographic information, combined with GIS technology,
                the data is displayed directly in the browser—essentially a GIS development project.
                <br>
                I encountered many challenges along the way, such as excessively long coordinate strings for
                multipolygons, which required splitting them into smaller chunks to send from the backend, and large
                data volumes that sometimes caused retrieval failures. These were significant obstacles for me, but
                thankfully I managed to overcome them and complete the task.
                <br>
                I suppose this marks my entry into the development industry.
                For more information, please contact: xxxxiaoyi97@gmail.com, hxy.
                <br>
                <hr>

                本项目的主要数据来源于 Police UK 和 https://geoportal.statistics.gov.uk/。
                这是我第一次独立完成的全栈开发项目。虽然项目规模不大，但对我来说是向前迈出的重要一步。从最初的迷茫、不清楚函数与代码的逻辑，到后期的豁然开朗，这个过程让我收获了许多成长与经验。
                <br>
                在项目中，我一次性学习并应用了 Vue、面向对象编程（OOP）、防抖、HTTP、fetch、跨域请求
                以及前端三大核心技术的综合运用，这极大地提升了我对完整框架的认知。作为一名非计算机专业背景的学习者，这样的进步尤为宝贵。
                <br>
                该在线地图的主要功能是获取英国各地区的犯罪坐标点，并通过调用警局 API 与地理信息数据，结合 GIS 技术，将数据可视化呈现在浏览器中，可视为一次 GIS 开发实践。
                <br>
                开发过程中，我遇到了不少挑战，例如多面区域（MultiPolygon）坐标字符串过长，需要在后端切分成多段发送，以及数据量过大导致的请求失败问题。这些问题对我来说是很大的考验，但最终我成功解决并完成了项目。
                <br>
                我认为，这次经历算是我正式踏入开发领域的起点。
                更多信息请联系：xxxxiaoyi97@gmail.com, hxy。
            </p>
        </div>
    </div>

</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router';


//获取实例路由
const router = useRouter()
const forces = ref([])

//定义跳转城市
function go(name) {
    router.push({ name: 'city', params: { slug: name } })
}
//获取数据
onMounted(async () => {
    const res = await fetch('/geojson/forces_split/forces.json')
    forces.value = await res.json()
})
//定义搜索
const keyword = ref('')
const filteredForces = computed(() => {
    const q = keyword.value.toLowerCase()
    if (!q) return forces.value
    return forces.value.filter(f => f.name.toLowerCase().includes(q))
})



</script>
<style scoped>
.select-wrap h1 {
    font-size: 50px;
    font-weight: 600;
    margin-bottom: 16px;
    text-align: center;
}

.select-wrap {
    max-width: 960px;
    padding: 16px;
    margin: 0 auto;
}

h1 {
    font-size: 50px;
    font-weight: 600;
    margin-bottom: 16px;
    text-align: center;
    color: #8fb6ff;
}

.force-btn {
    font-size: 20px;
    padding: 20px 30px;
    border-radius: 10px;
    box-shadow: 0 2px 10px rgba(43, 124, 255, .18);
    transition: transform .05s ease, box-shadow .15s ease, background-color .2s;
}

.force-btn:hover {
    box-shadow: 0 4px 14px rgba(43, 124, 255, .24);
}

.force-btn:active {
    transform: translateY(1px);
}

/* 作者介绍卡片，与页面主题一致 */
.about-card {
    margin-top: 20px;
    padding: 16px 18px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.9);
    box-shadow: 0 6px 20px rgba(43, 124, 255, 0.12);
    border: 1px solid rgba(43, 124, 255, 0.18);
}

.about-card h2 {
    margin: 0 0 8px;
    font-size: 20px;
    color: #2b7cff;
}

.about-card p {
    margin: 0;
    color: #7c4dff;
    line-height: 1.6;
}
</style>