const cron = require('node-cron');
const certScanner = require('./certScanner');
const renewalService = require('./renewalService');
const reportService = require('./reportService');

class Scheduler {
  constructor() {
    this.jobs = [];
  }

  start() {
    console.log('启动定时任务调度器...');

    const scanJob = cron.schedule('0 2 * * *', async () => {
      console.log('执行每日证书扫描...');
      try {
        await certScanner.scanAllCertificates();
        console.log('每日证书扫描完成');
      } catch (err) {
        console.error('每日证书扫描失败:', err);
      }
    });
    this.jobs.push({ name: 'daily-scan', job: scanJob });

    const renewalJob = cron.schedule('0 3 * * *', async () => {
      console.log('执行续期检查...');
      try {
        await renewalService.checkRenewals();
        console.log('续期检查完成');
      } catch (err) {
        console.error('续期检查失败:', err);
      }
    });
    this.jobs.push({ name: 'renewal-check', job: renewalJob });

    const reportJob = cron.schedule('0 1 * * *', async () => {
      console.log('生成每日报告...');
      try {
        await reportService.generateDailyReport();
        console.log('每日报告生成完成');
      } catch (err) {
        console.error('每日报告生成失败:', err);
      }
    });
    this.jobs.push({ name: 'daily-report', job: reportJob });

    console.log(`已启动 ${this.jobs.length} 个定时任务`);
  }

  getJobs() {
    return this.jobs.map(j => ({ name: j.name, status: j.job.running ? 'running' : 'stopped' }));
  }

  stop() {
    this.jobs.forEach(j => j.job.stop());
    console.log('所有定时任务已停止');
  }
}

module.exports = new Scheduler();
