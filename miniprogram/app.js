const config=require('./config');
App({globalData:{demo:true,cloudReady:false},onShow(options){require('./utils/cloud-share-entry').receive(options)},onLaunch(){if(config.cloudEnv&&wx.cloud){try{wx.cloud.init({env:config.cloudEnv,traceUser:false});this.globalData.cloudReady=true}catch(e){this.globalData.cloudReady=false}}}});
