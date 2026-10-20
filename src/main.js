import { createApp } from 'vue'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import { Delete, Download, Files, Picture, RefreshRight, UploadFilled } from '@element-plus/icons-vue'
import { setupApp } from './app-setup.js'
import { appTemplate } from './app-template.js'
import './style.css'

createApp({
  components: { Delete, Download, Files, Picture, RefreshRight, UploadFilled },
  setup: setupApp,
  template: appTemplate,
}).use(ElementPlus).mount('#app')
