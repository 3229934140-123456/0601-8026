import React, { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Space,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  Upload,
  message,
  DatePicker,
  Card,
  Row,
  Col,
  Statistic
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  UploadOutlined,
  ReloadOutlined,
  FileTextOutlined,
  EyeOutlined,
  ThunderboltOutlined,
  RocketOutlined
} from '@ant-design/icons';
import { certApi, serverApi } from '../api';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';

const { Option } = Select;
const { RangePicker } = DatePicker;

function Certificates() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [certs, setCerts] = useState([]);
  const [stats, setStats] = useState(null);
  const [servers, setServers] = useState([]);
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [deployModalVisible, setDeployModalVisible] = useState(false);
  const [selectedCert, setSelectedCert] = useState(null);
  const [form] = Form.useForm();
  const [requestForm] = Form.useForm();
  const [deployForm] = Form.useForm();

  const [filters, setFilters] = useState({
    domain: '',
    status: '',
    importance: '',
    securityLevel: '',
    serverId: '',
    sortBy: 'days_remaining',
    sortOrder: 'asc'
  });

  useEffect(() => {
    loadData();
    loadServers();
  }, [filters]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [certResult, statsResult] = await Promise.all([
        certApi.getList(filters),
        certApi.getStats()
      ]);
      
      if (certResult.success) {
        setCerts(certResult.data || []);
      }
      if (statsResult.success) {
        setStats(statsResult.data);
      }
    } catch (err) {
      message.error('加载证书列表失败');
    } finally {
      setLoading(false);
    }
  };

  const loadServers = async () => {
    try {
      const result = await serverApi.getList();
      if (result.success) {
        setServers(result.data || []);
      }
    } catch (err) {
      console.error('加载服务器列表失败');
    }
  };

  const getStatusTag = (status) => {
    const map = {
      valid: { text: '有效', color: 'green' },
      expiring_soon: { text: '即将到期', color: 'orange' },
      expired: { text: '已过期', color: 'red' },
      invalid: { text: '无效', color: 'default' }
    };
    const s = map[status] || { text: status, color: 'default' };
    return <Tag color={s.color}>{s.text}</Tag>;
  };

  const getSecurityTag = (level) => {
    const map = {
      high: { text: '高', color: 'green' },
      medium: { text: '中', color: 'orange' },
      low: { text: '低', color: 'red' }
    };
    const s = map[level] || { text: level, color: 'default' };
    return <Tag color={s.color}>{s.text}</Tag>;
  };

  const getImportanceTag = (level) => {
    const map = {
      critical: { text: '关键', color: 'red' },
      high: { text: '高', color: 'orange' },
      normal: { text: '普通', color: 'blue' },
      low: { text: '低', color: 'default' }
    };
    const s = map[level] || { text: level, color: 'default' };
    return <Tag color={s.color}>{s.text}</Tag>;
  };

  const handleUpload = async (values) => {
    try {
      await certApi.upload({
        domain: values.domain,
        certContent: values.certContent,
        keyContent: values.keyContent,
        csrContent: values.csrContent,
        serverId: values.serverId,
        importance: values.importance,
        owner: values.owner
      });
      message.success('证书上传成功');
      setUploadModalVisible(false);
      form.resetFields();
      loadData();
    } catch (err) {
      message.error('上传失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleRequest = async (values) => {
    try {
      await certApi.request({
        domain: values.domain,
        csrContent: values.csrContent,
        serverId: values.serverId
      });
      message.success('证书申请成功');
      setRequestModalVisible(false);
      requestForm.resetFields();
      loadData();
    } catch (err) {
      message.error('申请失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleDeploy = async (values) => {
    try {
      await certApi.deploy(selectedCert.id, {
        serverId: values.serverId,
        operator: 'admin'
      });
      message.success('部署任务已提交');
      setDeployModalVisible(false);
      deployForm.resetFields();
      loadData();
    } catch (err) {
      message.error('部署失败: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleScan = async (certId) => {
    try {
      await certApi.scanSingle(certId);
      message.success('扫描完成');
      loadData();
    } catch (err) {
      message.error('扫描失败');
    }
  };

  const handleScanAll = async () => {
    try {
      await certApi.scanAll();
      message.success('批量扫描已启动');
      setTimeout(loadData, 2000);
    } catch (err) {
      message.error('扫描失败');
    }
  };

  const columns = [
    {
      title: '域名',
      dataIndex: 'domain',
      key: 'domain',
      width: 200,
      render: (text, record) => (
        <a onClick={() => navigate(`/certificates/${record.id}`)}>{text}</a>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: getStatusTag
    },
    {
      title: '安全级别',
      dataIndex: 'security_level',
      key: 'security_level',
      width: 100,
      render: getSecurityTag
    },
    {
      title: '剩余天数',
      dataIndex: 'days_remaining',
      key: 'days_remaining',
      width: 100,
      sorter: true,
      render: (days) => {
        if (days <= 0) return <span style={{ color: '#f5222d' }}>已过期</span>;
        if (days <= 7) return <span style={{ color: '#fa8c16' }}>{days}天</span>;
        return <span>{days}天</span>;
      }
    },
    {
      title: '到期时间',
      dataIndex: 'not_after',
      key: 'not_after',
      width: 180,
      render: (date) => date ? dayjs(date).format('YYYY-MM-DD HH:mm') : '-'
    },
    {
      title: '服务器',
      dataIndex: 'server_name',
      key: 'server_name',
      width: 150,
      render: (name, record) => name || record.ip_address || '未绑定'
    },
    {
      title: '重要级别',
      dataIndex: 'importance',
      key: 'importance',
      width: 100,
      render: getImportanceTag
    },
    {
      title: '负责人',
      dataIndex: 'owner',
      key: 'owner',
      width: 100
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/certificates/${record.id}`)}>详情</Button>
          <Button type="link" size="small" icon={<ThunderboltOutlined />} onClick={() => handleScan(record.id)}>扫描</Button>
          <Button type="link" size="small" icon={<RocketOutlined />} onClick={() => { setSelectedCert(record); setDeployModalVisible(true); }}>部署</Button>
        </Space>
      )
    }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>证书管理</h2>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
          <Button icon={<ThunderboltOutlined />} onClick={handleScanAll}>批量扫描</Button>
          <Button icon={<UploadOutlined />} onClick={() => setUploadModalVisible(true)}>上传证书</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setRequestModalVisible(true)}>申请证书</Button>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic title="证书总数" value={stats?.total || 0} valueStyle={{ color: '#1677ff' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="有效证书" value={stats?.valid || 0} valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="即将到期" value={stats?.expiring_30d || 0} valueStyle={{ color: '#fa8c16' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="已过期" value={stats?.expired || 0} valueStyle={{ color: '#f5222d' }} />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap size="middle">
          <Input
            placeholder="搜索域名"
            prefix={<SearchOutlined />}
            style={{ width: 200 }}
            value={filters.domain}
            onChange={e => setFilters({ ...filters, domain: e.target.value })}
            allowClear
          />
          <Select
            placeholder="状态筛选"
            style={{ width: 120 }}
            value={filters.status || undefined}
            onChange={val => setFilters({ ...filters, status: val || '' })}
            allowClear
          >
            <Option value="valid">有效</Option>
            <Option value="expiring_soon">即将到期</Option>
            <Option value="expired">已过期</Option>
            <Option value="invalid">无效</Option>
          </Select>
          <Select
            placeholder="安全级别"
            style={{ width: 120 }}
            value={filters.securityLevel || undefined}
            onChange={val => setFilters({ ...filters, securityLevel: val || '' })}
            allowClear
          >
            <Option value="high">高</Option>
            <Option value="medium">中</Option>
            <Option value="low">低</Option>
          </Select>
          <Select
            placeholder="服务器"
            style={{ width: 150 }}
            value={filters.serverId || undefined}
            onChange={val => setFilters({ ...filters, serverId: val || '' })}
            allowClear
          >
            {servers.map(s => (
              <Option key={s.id} value={s.id}>{s.name}</Option>
            ))}
          </Select>
          <Select
            placeholder="重要级别"
            style={{ width: 120 }}
            value={filters.importance || undefined}
            onChange={val => setFilters({ ...filters, importance: val || '' })}
            allowClear
          >
            <Option value="critical">关键</Option>
            <Option value="high">高</Option>
            <Option value="normal">普通</Option>
            <Option value="low">低</Option>
          </Select>
          <Select
            placeholder="排序"
            style={{ width: 150 }}
            value={`${filters.sortBy}_${filters.sortOrder}`}
            onChange={val => {
              const [sortBy, sortOrder] = val.split('_');
              setFilters({ ...filters, sortBy, sortOrder });
            }}
          >
            <Option value="days_remaining_asc">剩余天数 ↑</Option>
            <Option value="days_remaining_desc">剩余天数 ↓</Option>
            <Option value="domain_asc">域名 A-Z</Option>
            <Option value="not_after_asc">到期时间 ↑</Option>
            <Option value="not_after_desc">到期时间 ↓</Option>
          </Select>
        </Space>
      </Card>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={certs}
        pagination={{ pageSize: 20, showSizeChanger: true }}
        scroll={{ x: 1200 }}
      />

      <Modal
        title="上传证书"
        open={uploadModalVisible}
        onCancel={() => setUploadModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleUpload}>
          <Form.Item name="domain" label="域名" rules={[{ required: true, message: '请输入域名' }]}>
            <Input placeholder="例如: www.example.com" />
          </Form.Item>
          <Form.Item name="certContent" label="证书内容 (PEM)" rules={[{ required: true, message: '请输入证书内容' }]}>
            <Input.TextArea rows={6} placeholder="-----BEGIN CERTIFICATE-----..." />
          </Form.Item>
          <Form.Item name="keyContent" label="私钥内容 (PEM)">
            <Input.TextArea rows={6} placeholder="-----BEGIN PRIVATE KEY-----..." />
          </Form.Item>
          <Form.Item name="csrContent" label="CSR内容">
            <Input.TextArea rows={4} placeholder="-----BEGIN CERTIFICATE REQUEST-----..." />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="serverId" label="绑定服务器">
                <Select placeholder="选择服务器">
                  {servers.map(s => (
                    <Option key={s.id} value={s.id}>{s.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="importance" label="重要级别">
                <Select defaultValue="normal">
                  <Option value="critical">关键</Option>
                  <Option value="high">高</Option>
                  <Option value="normal">普通</Option>
                  <Option value="low">低</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="owner" label="负责人">
            <Input placeholder="负责人姓名" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>上传证书</Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="申请证书"
        open={requestModalVisible}
        onCancel={() => setRequestModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={requestForm} layout="vertical" onFinish={handleRequest}>
          <Form.Item name="domain" label="域名" rules={[{ required: true, message: '请输入域名' }]}>
            <Input placeholder="例如: www.example.com" />
          </Form.Item>
          <Form.Item name="csrContent" label="CSR内容">
            <Input.TextArea rows={6} placeholder="-----BEGIN CERTIFICATE REQUEST-----..." />
          </Form.Item>
          <Form.Item name="serverId" label="部署到服务器">
            <Select placeholder="选择服务器">
              {servers.map(s => (
                <Option key={s.id} value={s.id}>{s.name}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>提交申请</Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="部署证书"
        open={deployModalVisible}
        onCancel={() => setDeployModalVisible(false)}
        footer={null}
      >
        <Form form={deployForm} layout="vertical" onFinish={handleDeploy}>
          <Form.Item label="证书域名">
            <Input value={selectedCert?.domain} disabled />
          </Form.Item>
          <Form.Item name="serverId" label="目标服务器" rules={[{ required: true, message: '请选择服务器' }]}>
            <Select placeholder="选择服务器">
              {servers.map(s => (
                <Option key={s.id} value={s.id}>{s.name} ({s.ip_address})</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>确认部署</Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Certificates;
