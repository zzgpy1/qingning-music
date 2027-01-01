import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { applyTheme, getTheme } from './theme'
import './style.css'

applyTheme(getTheme())

createApp(App).use(createPinia()).use(router).mount('#app')
