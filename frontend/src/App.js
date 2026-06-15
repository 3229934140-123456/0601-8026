import React from 'react';
import { Layout, Menu } from 'antd';
import {
  DashboardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  BellOutlined,
  SettingOutlined,
  BarChartOutlined
} from '@ant-design/icons';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Certificates from './pages/Certificates';
import CertificateDetail from './pages/CertificateDetail';
import WorkOrders from './pages/WorkOrders';
import Reports from './pages/Reports';
import Servers from './pages/Servers';
import Renewals from './pages/Renewals';

const { Header, Sider, Content } = Layout;

const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: <Link to="/">总览仪表盘</Link> },
  { key: '/certificates', icon: <FileTextOutlined />, label: <Link to="/certificates">证书管理</Link> },
  { key: '/workorders', icon: <SettingOutlined />, label: <Link to="/workorders">工单管理</Link> },
  { key: '/renewals', icon: <BellOutlined />, label: <Link to="/renewals">续期任务</Link> },
  { key: '/servers', icon: <DatabaseOutlined />, label: <Link to="/servers">服务器管理</Link> },
  { key: '/reports', icon: <BarChartOutlined />, label: <Link to="/reports">报表中心</Link> }
];

function App() {
  const location = useLocation();
  const selectedKey = location.pathname.startsWith('/certificates/') ? '/certificates' : location.pathname;

  return (
    <Layout className="app-layout">
      <Header className="app-header">
        <div className="app-logo">
          <FileTextOutlined style={{ fontSize: 24 }} />
          SSL证书管理系统
        </div>
      </Header>
      <Layout>
        <Sider width={200} theme="light">
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            items={menuItems}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>
        <Content className="app-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/certificates" element={<Certificates />} />
            <Route path="/certificates/:id" element={<CertificateDetail />} />
            <Route path="/workorders" element={<WorkOrders />} />
            <Route path="/renewals" element={<Renewals />} />
            <Route path="/servers" element={<Servers />} />
            <Route path="/reports" element={<Reports />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

export default App;
