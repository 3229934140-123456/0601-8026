import React, { useState, useEffect } from 'react';
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  Table,
  Tabs,
  Row,
  Col,
  Statistic,
  Progress,
  message,
  Modal,
  Form,
  Select,
  Input
} from 'antd';
import {
  ArrowLeftOutlined,
  ThunderboltOutlined,
  RocketOutlined,
  FileTextOutlined,
  ReloadOutlined,
  EditOutlined
} from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import { certApi, serverApi, workOrderApi } from '../api';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';

const { TabPane } = Tabs;
const { Option } = Select;

function CertificateDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [cert, setCert] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [deployHistory, setDeployHistory] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [servers, setServers] = useState([]);
  const [deployModalVisible, setDeployModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [deployForm] = Form.useForm();
  const [editForm] = Form.useForm();

  useEffect(() => {
    loadData();
    loadServers();
  }, [id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [certResult, scanResult, deployResult, woResult] = await Promise.all([
        certApi.getById(id),
        certApi.getScanHistory(id, 30),
        certApi.getDeployHistory(id, 20),
        workOrderApi.getList({ certId: id })
      ]);

      if (certResult.success) setCert(certResult.data);
      if (scanResult.success) setScanHistory(scanResult.data || []);
      if (deployResult.success) setDeployHistory(deployResult.data || []);
      if (woResult.success) setWorkOrders(woResult.data || []);
    } catch (err) {
      message.error('加载证书详情失败');
    } finally {
      setLoading(false);
    }
  };

  const loadServers = async () => {
    try {
      const result = await serverApi.getList();
      if (result.success) setServers(result.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleScan = async () => {
    try {
      await certApi.scanSingle(id);
      message.success('扫描完成');
      loadData();
    } catch (err) {
      message.error('扫描失败');
    }
  };

  const handleDeploy = async (values) => {
    try {
      await certApi.deploy(id, { serverId: values.serverId, operator: 'admin' });
      message.success('部署成功');
      setDeployModalVisible(false);
      loadData();
    } catch (err) {
      message.error('部署失败');
    }
  };

  const handleEdit = async (values) => {
    try {
      await certApi.update(id, values);
      message.success('更新成功');
      setEditModalVisible(false);
      loadData();
    } catch (err) {
      message.error('更新失败');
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

  const getScanTrendOption = () => {
    const history = [...scanHistory].reverse();
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['剩余天数'] },
      xAxis: {
        type: 'category',
        data: history.map(h => dayjs(h.scan_time).format('MM-DD HH:mm')),
        axisLabel: { rotate: 45 }
      },
      yAxis: { type: 'value', name: '天数' },
      series: [{
        name: '剩余天数',
        type: 'line',
        data: history.map(h => h.days_remaining || 0),
        smooth: true,
        areaStyle: { opacity: 0.3 },
        lineStyle: { color: '#1677ff' },
        itemStyle: { color: '#1677ff' }
      }]
    };
  };

  const scanColumns = [
    { title: '扫描时间', dataIndex: 'scan_time', key: 'scan_time', render: t => dayjs(t).format('YYYY-MM-DD HH:mm:ss') },
    { title: '状态', dataIndex: 'status', key: 'status', render: s => getStatusTag(s) },
    { title: '安全级别', dataIndex: 'security_level', key: 'security_level', render: l => getSecurityTag(l) },
    { title: '剩余天数', dataIndex: 'days_remaining', key: 'days_remaining' },
    { title: '链完整', dataIndex: 'chain_complete', key: 'chain_complete', render: c => c ? <Tag color="green">是</Tag> : <Tag color="red">否</Tag> },
    { title: '错误信息', dataIndex: 'error_message', key: 'error_message', render: e => e || '-' }
  ];

  const deployColumns = [
    { title: '部署时间', dataIndex: 'deployed_at', key: 'deployed_at', render: t => dayjs(t).format('YYYY-MM-DD HH:mm:ss') },
    { title: '类型', dataIndex: 'deploy_type', key: 'deploy_type', render: t => t === 'rollback' ? <Tag color="orange">回滚</Tag> : <Tag color="blue">部署</Tag> },
    { title: '服务器', dataIndex: 'server_name', key: 'server_name' },
    { title: '状态', dataIndex: 'status', key: 'status', render: s => s === 'success' ? <Tag color="green">成功</Tag> : <Tag color="red">失败</Tag> },
    { title: '操作人', dataIndex: 'operator', key: 'operator' },
    { title: '结果', dataIndex: 'result', key: 'result' }
  ];

  const woColumns = [
    { title: '标题', dataIndex: 'title', key: 'title' },
    { title: '类型', dataIndex: 'type', key: 'type', render: t => t === 'risk' ? '风险' : '其他' },
    { title: '风险等级', dataIndex: 'risk_level', key: 'risk_level', render: r => r === 'high' ? <Tag color="red">高</Tag> : r === 'medium' ? <Tag color="orange">中</Tag> : <Tag color="blue">低</Tag> },
    { title: '状态', dataIndex: 'status', key: 'status', render: s => s === 'pending' ? <Tag color="orange">待处理</Tag> : s === 'in_progress' ? <Tag color="blue">处理中</Tag> : <Tag color="green">已解决</Tag> },
    { title: '负责人', dataIndex: 'assignee', key: 'assignee' },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', render: t => dayjs(t).format('YYYY-MM-DD HH:mm') }
  ];

  if (!cert) {
    return <div style={{ textAlign: 'center', padding: 50 }}>加载中...</div>;
  }

  const daysRemaining = cert.days_remaining || 0;
  const progressPercent = Math.min(100, Math.max(0, (daysRemaining / 365) * 100));
  const progressStatus = daysRemaining <= 7 ? 'exception' : (daysRemaining <= 30 ? 'normal' : 'success');

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/certificates')}>返回列表</Button>
      </div>

      <Card
        title={
          <Space>
            <FileTextOutlined style={{ fontSize: 24, color: '#1677ff' }} />
            <span style={{ fontSize: 20 }}>{cert.domain}</span>
            {getStatusTag(cert.status)}
          </Space>
        }
        extra={
          <Space>
            <Button icon={<EditOutlined />} onClick={() => { editForm.setFieldsValue(cert); setEditModalVisible(true); }}>编辑</Button>
            <Button icon={<ThunderboltOutlined />} onClick={handleScan}>扫描验证</Button>
            <Button type="primary" icon={<RocketOutlined />} onClick={() => setDeployModalVisible(true)}>部署</Button>
          </Space>
        }
      >
        <Row gutter={24}>
          <Col span={18}>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="证书状态">{getStatusTag(cert.status)}</Descriptions.Item>
              <Descriptions.Item label="安全级别">{getSecurityTag(cert.security_level)}</Descriptions.Item>
              <Descriptions.Item label="重要级别">{getImportanceTag(cert.importance)}</Descriptions.Item>
              <Descriptions.Item label="证书链完整">{cert.chain_complete ? <Tag color="green">完整</Tag> : <Tag color="red">不完整</Tag>}</Descriptions.Item>
              <Descriptions.Item label="签发机构">{cert.issuer || '-'}</Descriptions.Item>
              <Descriptions.Item label="序列号">{cert.serial_number || '-'}</Descriptions.Item>
              <Descriptions.Item label="生效时间">{cert.not_before ? dayjs(cert.not_before).format('YYYY-MM-DD HH:mm:ss') : '-'}</Descriptions.Item>
              <Descriptions.Item label="到期时间">{cert.not_after ? dayjs(cert.not_after).format('YYYY-MM-DD HH:mm:ss') : '-'}</Descriptions.Item>
              <Descriptions.Item label="指纹">{cert.fingerprint || '-'}</Descriptions.Item>
              <Descriptions.Item label="服务器">{cert.server_name || cert.ip_address || '未绑定'}</Descriptions.Item>
              <Descriptions.Item label="负责人">{cert.owner || '-'}</Descriptions.Item>
              <Descriptions.Item label="最后扫描">{cert.last_scanned_at ? dayjs(cert.last_scanned_at).format('YYYY-MM-DD HH:mm:ss') : '-'}</Descriptions.Item>
            </Descriptions>
          </Col>
          <Col span={6}>
            <Card style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 48, fontWeight: 'bold', color: daysRemaining <= 7 ? '#f5222d' : (daysRemaining <= 30 ? '#fa8c16' : '#52c41a') }}>
                {daysRemaining <= 0 ? '已过期' : `${daysRemaining}天`}
              </div>
              <div style={{ color: '#666', marginTop: 8 }}>剩余有效期</div>
              <Progress 
                percent={Math.round(progressPercent)} 
                status={progressStatus}
                style={{ marginTop: 16 }}
              />
            </Card>
          </Col>
        </Row>
      </Card>

      <Card style={{ marginTop: 16 }}>
        <Tabs defaultActiveKey="scan">
          <TabPane tab="扫描历史" key="scan">
            <Table
              size="small"
              dataSource={scanHistory}
              columns={scanColumns}
              rowKey="id"
              pagination={{ pageSize: 10 }}
            />
          </TabPane>
          <TabPane tab="部署历史" key="deploy">
            <Table
              size="small"
              dataSource={deployHistory}
              columns={deployColumns}
              rowKey="id"
              pagination={{ pageSize: 10 }}
            />
          </TabPane>
          <TabPane tab="相关工单" key="workorders">
            <Table
              size="small"
              dataSource={workOrders}
              columns={woColumns}
              rowKey="id"
              pagination={{ pageSize: 10 }}
            />
          </TabPane>
          <TabPane tab="趋势图表" key="trend">
            <div style={{ height: 350, padding: 20 }}>
              <ReactECharts option={getScanTrendOption()} style={{ height: 300 }} />
            </div>
          </TabPane>
        </Tabs>
      </Card>

      <Modal
        title="部署证书"
        open={deployModalVisible}
        onCancel={() => setDeployModalVisible(false)}
        footer={null}
      >
        <Form form={deployForm} layout="vertical" onFinish={handleDeploy}>
          <Form.Item name="serverId" label="目标服务器" rules={[{ required: true, message: '请选择服务器' }]}>
            <Select placeholder="选择服务器">
              {servers.map(s => (
                <Option key={s.id} value={s.id}>{s.name} ({s.ip_address}:{s.port || 443})</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>确认部署</Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="编辑证书信息"
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        footer={null}
        width={500}
      >
        <Form form={editForm} layout="vertical" onFinish={handleEdit}>
          <Form.Item name="importance" label="重要级别">
            <Select>
              <Option value="critical">关键</Option>
              <Option value="high">高</Option>
              <Option value="normal">普通</Option>
              <Option value="low">低</Option>
            </Select>
          </Form.Item>
          <Form.Item name="owner" label="负责人">
            <Input />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>保存</Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default CertificateDetail;
