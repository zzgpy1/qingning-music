import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '@/views/Home.vue'
import Rank from '@/views/Rank.vue'
import RankDetail from '@/views/RankDetail.vue'
import Mine from '@/views/Mine.vue'
import Settings from '@/views/Settings.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: Home },
    { path: '/rank', name: 'rank', component: Rank },
    { path: '/rank/:source/:id', name: 'rank-detail', component: RankDetail },
    { path: '/mine', name: 'mine', component: Mine },
    { path: '/settings', name: 'settings', component: Settings },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

export default router
