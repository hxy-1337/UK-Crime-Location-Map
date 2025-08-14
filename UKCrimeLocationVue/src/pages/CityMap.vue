<template>
    <div>
        <h1>Cirme Location Map Page</h1>
        <!-- 工具条 -->
        <el-form inline class='toolbar' style='margin: 8px 0 12px;'>
            <!-- 日期 -->
            <el-form-item>
                <template #label><span class="filter-label">Year</span></template>
                <el-select v-model="year" placeholder='Select year' style="width: 120px;">
                    <el-option v-for="y in yearOptions" :key='y' :label="y" :value="y" />
                </el-select>
            </el-form-item>

            <el-form-item>
                <template #label><span class="filter-label">Month</span></template>
                <el-select v-model="month" placeholder='Select month' style="width: 120px;">
                    <el-option v-for="y in monthOptions" :key='y' :label="y" :value="y" />
                </el-select>
            </el-form-item>
            <!-- 犯罪类型栏 -->
            <el-form-item>
                <template #label><span class="filter-label">Crime type</span></template>
                <el-select v-model="category" placeholder="Select type" style="width: 180px;">
                    <el-option v-for="t in categoryOptions" :key='t.value' :label='t.label'
                        :value='t.value'></el-option>
                </el-select>
            </el-form-item>
            <!-- 当前日期 -->
            <el-form-item>
                <div class="meta-line date">
                    <span class="meta-label">Current:</span>
                    <span class="area-badge">{{ year }}-{{ month }}</span>
                </div>
            </el-form-item>
            <!-- 查询按钮 -->

            <el-form-item>
                <el-button class="map-btn" type="primary" :loading="loading" :disabled="loading"
                    @click="reloadCrimes">Search</el-button>
            </el-form-item>

            <el-form-item>
                <el-button class="map-btn" type="primary" @click="goback()">Back to Home</el-button>
            </el-form-item>

        </el-form>

        <div class="meta-line area">
            <span class="meta-label">Current area:</span>
            <span class="area-badge">{{ slug }}</span>
        </div>
        <div class="map-wrap" v-loading="loading">
            <div id="map"></div>


            <div v-if="noData" class="map-empty">
                <p>No data for this date/category</p>
                <el-button class="map-btn reset-btn" type="primary" @click="resetNoData()">Reset</el-button>
            </div>
            <div class="map-legend">
                <div><span class="dot hotspot"></span> Hotspot (aggregated)</div>
                <div><span class="dot point"></span> Single case</div>
                <div class="note">Date: {{ year }}-{{ month }} | Type: {{ category }}</div>
            </div>
        </div>

    </div>
</template>

<!-- 前面是DOM -->

<!-- ///下面是JS//// -->
<script setup>
//引入工具函数
import { generateYearList, generateMonthList } from '../utils/date.js'
import { debounce } from '../utils/time.js';
//引入地图渲染器
import { MapRenderer } from '../render/MapRenderer.js';
//引入获取犯罪数据API
import { CrimesApi } from '../services/CrimesApi.js';
//引入路由
import { useRoute, useRouter } from 'vue-router';
//引入vue
import { onMounted, onBeforeUnmount, ref, computed, watch } from 'vue';//前者是组件挂载时执行，后者是摧毁时执行
//引入leaflet
import L from 'leaflet' //这是这个地图框架的全局对象
import 'leaflet/dist/leaflet.css'
//引入element-plus
import { ElMessage } from 'element-plus'

//引入简化获取数据边界功能 
import { fastHullPolyString } from "../utils/fastPoly.js";


//创建API实例
const api = new CrimesApi('http://localhost:1337');

///////////中心点临时存放，后面调用api
let centerLatLng = null

/////存放犯罪数据
// let crimesLayer = null

let allCrimes = []

///取消旧查询控制
let abortController = null;

/////////储存加载的警局边界
let boundaryGeoJSON = null

////储存生成的poly字符串
let polyString = ''

///Canvas
// let CanvasRenderer = null
//是否没有数据
const noData = ref(false)


//当前选择年月用于API
const dateStr = computed(() => `${year.value}-${month.value}`);

////当前年月
const month = ref(String(new Date().getMonth() - 2).padStart(2, '0'))
const year = ref(new Date().getFullYear())

////年月下拉栏的数组
const yearOptions = ref([])
const monthOptions = ref([])
//初始化点渲染器
let mapRenderer = null


///生成年列表功能
// function generateYearList(startYear = 2020) {
//     const currentYear = new Date().getFullYear()
//     const arr = [];
//     for (let y = startYear; y <= currentYear; y++) {
//         arr.push(y)
//     }
//     return arr
// }


// ////生成月列表功能
// function generateMonthList() {
//     return Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
// }

// 初始化年月
yearOptions.value = generateYearList(2022);
monthOptions.value = generateMonthList();

////查询加载状态
const loading = ref(false)


///路由传递信息城市,当前路由信息
const route = useRoute()//读取当前路由信息，也就是哪个城市
const slug = route.params.slug
//
const router = useRouter()

//犯罪类型相应
const category = ref('all-crime')

// 犯罪下拉数据栏数组
const categoryOptions = ref([{ label: 'All crimes', value: 'all-crime' }]);

///////////根据日期查找犯罪类型功能
async function loadCategories() {

    try {
        const res = await fetch(`https://data.police.uk/api/crime-categories?date=${dateStr.value}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json()

        //创建数组保存犯罪类型对象
        const opts = data.map(d => ({ label: d.name, value: d.url }))
        opts.sort((a, b) => (a.value === "all-crime" ? -1 : b.value === "all-crime" ? 1 : 0))
        categoryOptions.value = opts
        //
        if (!opts.some(o => o.value === category.value)) {
            category.value = "all-crime"
        }
        // console.log('switch crime type list');
    } catch (e) {
        console.error('加载犯罪类型失败：', e);
        categoryOptions.value = [{ label: 'All crimes', value: 'all-crime' }];
        category.value = 'all-crime';

    }
}


////////////查询犯罪点触发功能
async function reloadCrimes() {
    resetNoData()
    if (!centerLatLng) {
        console.warn('center is null')
        return
    };

    //查询状态启动
    loading.value = true

    try {

        //取消就请求

        if (abortController) {
            abortController.abort()
        }
        abortController = new AbortController()

        //如果之前有点，直接清除
        if (mapRenderer.layer) mapRenderer.clear()

        // let allCrimes = []

        //通过poly面来获取范围内的犯罪记录
        // 用 poly POST 调后端

        // const res = await fetch("http://localhost:1337/proxy/crimes", {
        //     method: "POST",
        //     headers: { "Content-Type": "application/json" },

        //     body: JSON.stringify({
        //         category: category.value,
        //         poly: polyString,         // 
        //         date: dateStr.value
        //     }), signal: abortController.signal
        // });

        // console.log('req debug', {
        //     category: category.value,
        //     polyLen: polyString?.length,
        //     date: dateStr.value
        // });

        const { status, data } = await api.fetchCrimes({
            category: category.value,
            poly: polyString,
            date: dateStr.value,
            signal: abortController.signal
        })

        if (status === 404) return noData.value = true;
        if (status === 503) {
            ElMessage.warning({ message: 'Upstream busy, please try again later', showClose: true, duration: 2500 });
            return;
        }
        // if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // const data = await res.json();
        // const list = Array.isArray(data) ? data.slice(0, 100000) : [];
        /////////限制加载数量
        const list = data.slice(0, 100000);


        // ///////画圆点(旧的)
        // list.forEach((c) => {
        //     const lat = parseFloat(c?.location?.latitude)
        //     const lng = parseFloat(c?.location?.longitude)
        //     if (Number.isFinite(lat) && Number.isFinite(lng)) {
        //         const m = L.circleMarker([lat, lng], { radius: 4, weight: 1, opacity: 0.9, fillOpacity: 0.6 })
        //         m.bindPopup(`<strong>${c.category || 'unknown'}</strong><br/>` +
        //             `${c.location?.street?.name || ''}<br/>${dateStr.value}`)
        //         crimesLayer.addLayer(m)
        //     }
        // })


        //// 新画圆点，采用分批加入
        // const markers = []
        // for (const c of list) {
        //     const lat = parseFloat(c?.location?.latitude)
        //     const lng = parseFloat(c?.location?.longitude)
        //     if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

        //     markers.push(
        //         L.circleMarker([lat, lng], {
        //             renderer: CanvasRenderer,   // 用 Canvas 渲染
        //             radius: 3,                  // 稍减半径以提升密集区域性能
        //             weight: 1,
        //             opacity: 0.8,
        //             fillOpacity: 0.6
        //         }).bindPopup(
        //             `<strong>${c.category || 'unknown'}</strong><br/>` +
        //             `${c.location?.street?.name || ''}<br/>${dateStr.value}`
        //         )
        //     )
        // }
        // await addLayersInChunks(crimesLayer, markers, 800)

        ////将后端获取到的地理数据传递到外部
        allCrimes = list

        //实行根据不同缩放渲染点的函数
        // await renderByZoom()
        await mapRenderer.renderByZoom(allCrimes)
        /////如果有实际生成的点，就调整一下试图缩放
        if (list.length > 0) {
            // const bounds = getBoundsFromLayerGroup(crimesLayer)
            // if (bounds.isValid()) map.fitBounds(bounds, { maxZoom: 14 })
            const bounds = mapRenderer.getBounds()
            if (bounds.isValid()) map.fitBounds(bounds, { maxZoom: 14 })
        } else {
            console.log('no data in this category or date');
        }

    } catch (e) {
        if (e.name === 'AbortError') {//忽略旧请求主动取消错误
            return
        }
        console.error('Failed to load crime', e);
    } finally {
        loading.value = false
    }

}






let map//地图实例

//挂载触发地图初始
onMounted(async () => {
    loadCategories()
    try {
        //读取中心点文件

        const res = await fetch('/geojson/forces_split/forces.json')
        const centers = await res.json()
        // console.log(centers);

        ////////////按照slug读取城市中心点


        const match = centers.find(item => item.name === slug)
        //定义center
        const center = match ? match.center : [53.8043, -1.5548];

        //将center传到外部临时center
        centerLatLng = center

        //从过刚刚的中心点match到的里面的file来找文件夹下的对应的边界json

        const boundaryFile = match?.file

        ///////

        map = L.map('map', { preferCanvas: true })//创建地图实例，优先使用canvas
        ///引入点渲染器
        mapRenderer = new MapRenderer(map, L, { chunkSize: 800, getDateText: () => dateStr.value })
        map.setView(center, 12)//设置地图初始化中心点等参数

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19, attribution: '© OpenStreetMap contributors'
        }).addTo(map)
        // CanvasRenderer = L.canvas({ padding: 0.2 })


        //挂载点绘制机制
        // 绑定缩放 & 移动事件（带防抖）
        // const scheduleRedraw = debounce(() => renderByZoom(), 200);
        const scheduleRedraw = debounce(() => mapRenderer.renderByZoom(allCrimes), 200);
        map.on('zoomend', scheduleRedraw);
        map.on('moveend', scheduleRedraw);

        ///犯罪点都加载在一个图层里，可以统一清除
        // crimesLayer = L.layerGroup().addTo(map)

        //边界渲染，封装效果不好，暂时放在这一页
        if (boundaryFile) {
            try {
                const boundaryRes = await fetch(`/geojson/forces_split/${boundaryFile}`)
                const boundaryData = await boundaryRes.json()

                ///这里获取边界json，用于加载犯罪功能处（async function reloadCrimes()）
                boundaryGeoJSON = boundaryData
                polyString = fastHullPolyString(boundaryGeoJSON, 300);
                console.log(`${polyString.length}`);


                const boundaryLayer = L.geoJSON(boundaryData, {
                    style: {
                        color: 'blue', weight: 2, fillOpacity: 0.1
                    }
                }).addTo(map)

                map.fitBounds(boundaryLayer.getBounds())

                //加载检测
                // console.log('Boundary loaded:', {
                //     hasData: !!boundaryGeoJSON,
                //     type: boundaryGeoJSON?.type,
                //     featCount: boundaryGeoJSON?.features?.length
                // });
            } catch (err) {
                console.log('Boundary loading failed', err);
                boundaryGeoJSON = null
            }
        }
    } catch (err) {
        console.log('Failed to load centroid file', err);
        centerLatLng = [53.8043, -1.5548]


        // 即使出错，也显示默认地图
        map = L.map('map').setView([53.8043, -1.5548], 12)
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap contributors'
        }).addTo(map)
    }

})
/////////////////



///手动计算获取犯罪点群范围函数
// function getBoundsFromLayerGroup(group) {
//     const latlngs = []
//     group.eachLayer(layer => {
//         if (layer.getLatLng) latlngs.push(layer.getLatLng())
//     })
//     return latlngs.length > 0 ? L.latLngBounds(latlngs) : null
// }

// ///分批加载点到crimeLayer函数
// async function addLayersInChunks(group, layers, chunkSize = 800) {
//     return new Promise((resolve) => {
//         let i = 0
//         function step() {
//             const end = Math.min(i + chunkSize, layers.length)
//             for (; i < end; i++) group.addLayer(layers[i])
//             if (i < layers.length) requestAnimationFrame(step)
//             else resolve()
//         }
//         requestAnimationFrame(step)
//     })

// }


//////防抖函数
// function debounce(fn, wait = 200) {
//     let t = null
//     return (...args) => {
//         clearTimeout(t)
//         t = setTimeout(() => fn(...args), wait)
//     }
// }

// ////格子函数

// function cellDegForZoom(z) {
//     if (z <= 9) return 0.25;
//     if (z <= 11) return 0.12;
//     if (z <= 12) return 0.08;
//     if (z <= 13) return 0.04;
//     return 0.02; // 近了更细
// }


////点聚集到网格里函数

// function aggregateToGrid(list, cellDeg) {
//     const cells = new Map();
//     for (const c of list) {
//         const lat = parseFloat(c?.location?.latitude);
//         const lng = parseFloat(c?.location?.longitude);
//         if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
//         const i = Math.floor(lat / cellDeg);
//         const j = Math.floor(lng / cellDeg);
//         const key = `${i},${j}`;
//         let cell = cells.get(key);
//         if (!cell) cells.set(key, cell = { count: 0, sumLat: 0, sumLng: 0 });
//         cell.count++; cell.sumLat += lat; cell.sumLng += lng;
//     }
//     return Array.from(cells.values()).map(c => ({
//         lat: c.sumLat / c.count,
//         lng: c.sumLng / c.count,
//         count: c.count,
//     }));
// }


/////远景渲染大点

// async function renderHotspots(list, zoom) {
//     const cellDeg = cellDegForZoom(zoom);
//     const aggs = aggregateToGrid(list, cellDeg);
//     const layers = [];
//     for (const a of aggs) {
//         const r = Math.min(24, Math.max(4, Math.sqrt(a.count))); // √count 做半径
//         layers.push(
//             L.circleMarker([a.lat, a.lng], {
//                 renderer: CanvasRenderer,  // 你已经有 CanvasRenderer
//                 radius: r,
//                 weight: 1,
//                 opacity: 0.9,
//                 fillOpacity: 0.35,
//                 color: "red"
//             }).bindTooltip(`≈ ${a.count} cases`)
//         );
//     }
//     await addLayersInChunks(crimesLayer, layers, 600);
// }
// ////近景真实点
// async function renderPoints(list) {
//     const layers = [];
//     for (const c of list) {
//         const lat = parseFloat(c?.location?.latitude);
//         const lng = parseFloat(c?.location?.longitude);
//         if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
//         layers.push(
//             L.circleMarker([lat, lng], {
//                 renderer: CanvasRenderer,
//                 radius: 3,
//                 weight: 1,
//                 opacity: 0.8,
//                 fillOpacity: 0.6,
//                 color: "black"
//             }).bindPopup(
//                 `<strong>${c.category || 'unknown'}</strong><br/>` +
//                 `${c.location?.street?.name || ''}<br/>${dateStr.value}`
//             )
//         );
//     }
//     await addLayersInChunks(crimesLayer, layers, 800);
// }

// //选择画法
// async function renderByZoom() {
//     if (!map || !crimesLayer) return;
//     crimesLayer.clearLayers();
//     if (!Array.isArray(allCrimes) || allCrimes.length === 0) return;

//     const z = map.getZoom();
//     if (z >= 14) {
//         await renderPoints(allCrimes);     // 近：画真实点
//     } else {
//         await renderHotspots(allCrimes, z); // 远：画热点
//     }
// }
///跳回城市选择页功能
function goback() {
    router.push({ name: 'home' })
}

////nodata
function resetNoData() {
    noData.value = false
}

////监听日期变化，执行犯罪类型栏刷新
watch(() => dateStr.value, () => {
    loadCategories()
})


//离开时销毁地图，防止内存泄漏
onBeforeUnmount(() => {
    if (abortController) abortController.abort();
    if (map) {
        map.remove()
        map = null
        mapRenderer.destroy()
    }
})

</script>












<!-- ////样式////-->


<style scoped>
#map {
    height: 80vh;
    z-index: 0
}

.map-wrap {
    position: relative;
}

.map-empty {
    font-size: 50px;
    font-weight: 600;
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: auto;
    background: rgba(255, 168, 168, 0.6);
}

.reset-btn {

    position: absolute;
    bottom: 25%;
    left: 50%;
    transform: translateX(-50%);
    font-size: 50px !important;
    width: 150px;
    height: 75px;
}



.map-legend {
    position: absolute;
    right: 12px;
    bottom: 50%;
    background: rgba(255, 255, 255, 0.92);
    padding: 8px 10px;
    border-radius: 6px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, .12);
    font-size: 12px;
    line-height: 1.4;
    z-index: 1000;

}

.map-legend .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    margin-right: 6px;
    vertical-align: middle;
}

.map-legend .hotspot {
    background: #ff3b30;
    border: 1px solid #c4231b;
}

.map-legend .point {
    background: #000;
    border: 1px solid #000;
}

.map-legend .note {
    margin-top: 4px;
    color: #555;
}

.map-btn {
    border-radius: 10px;
    font-weight: 600;
    padding: 8px 16px;
    font-size: 16px;
}

.meta-line {
    margin: 6px 0 10px;
}

.meta-line.area {
    margin: 0 auto;
    padding: 0 10px;
    text-align: center;
    margin-bottom: 10px;
}

.meta-line.area .area-badge {
    font-size: 30px;
}

.meta-line.area .meta-label {
    font-size: 30px;
}

.meta-label {
    color: #666;
    font-size: 14px;
    margin-right: 6px;
}

.area-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 999px;
    background: #eef3ff;
    border: 1px solid #cfe0ff;
    color: #2b7cff;
    font-size: 13px;
    font-weight: 600;
}

.toolbar {
    margin: 0 auto;
    padding: 0 10px;
    text-align: center;
    margin-bottom: 10px;
}

h1 {
    font-size: 50px;
    font-weight: 600;
    margin-bottom: 16px;
    text-align: center;
    color: #8fb6ff;
}

.filter-label {
    color: #2b7cff;
    font-weight: 600;
    font-size: 14px;
}
</style>
