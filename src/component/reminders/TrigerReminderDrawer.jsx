import { useState } from 'react';
import { Button, Table, Tabs } from "antd";
import { Input } from "../../ui/input";
import { Drawer } from '../../ui/drawer';
import { Modal } from '../../ui/modal';
import '../../styles/TrigerReminderDrawer.css';
import MySelect from '../common/MySelect';
import MyMenu from '../common/MyMenu';
import { BsFiletypeXls } from "react-icons/bs";

const { TabPane } = Tabs;
const filename="my-data.csv"

const parseBalanceAmount = (value) => {
  if (value == null) return 0;
  const parsed = parseFloat(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatOutstandingBalanceLikeHeader = (value) => {
  const amount = parseBalanceAmount(value);
  const amountText = `€${Math.abs(amount).toLocaleString("en-IE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const indicator = amount > 0 ? "Dr" : amount < 0 ? "Cr" : "";
  return {
    text: indicator ? `${amountText} (${indicator})` : amountText,
    color: amount > 0 ? "#cf1322" : "#389e0d",
  };
};

function TrigerReminderDrawer({ isOpen, onClose, isCancallation }) {
  const columns = [
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'Member#',
      dataIndex: 'memberNumber',
      key: 'memberNumber',
    },
    {
      title: 'Work Location',
      dataIndex: 'workLocation',
      key: 'workLocation',
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
    },
    {
      title: 'Outstanding Amount',
      dataIndex: 'outstandingAmount',
      key: 'outstandingAmount',
      render: (value) => {
        const { text, color } = formatOutstandingBalanceLikeHeader(value);
        return (
          <span style={{ color, fontWeight: 600 }}>
            {text}
          </span>
        );
      },
    },
    {
      title: 'Payment Type',
      dataIndex: 'paymentType',
      key: 'paymentType',
    },
    {
      title: 'Last Payment Date',
      dataIndex: 'lastPaymentDate',
      key: 'lastPaymentDate',
    },
    {
      title: 'Membership Expiry Date',
      dataIndex: 'membershipExpiryDate',
      key: 'membershipExpiryDate',
    },
  ];
  const convertToCSV = (data) => {
    const header = Object.keys(data[0]).join(",") + "\n"; // Create CSV header
    const rows = data.map(row => Object.values(row).join(",")).join("\n"); // Create CSV rows
    return header + rows;
  };
  const downloadCSV = () => {
    const csvData = convertToCSV(data);
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename || "data.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const data = [
    {
      key: '1',
      name: 'John Doe',
      memberNumber: '12345',
      workLocation: 'New York',
      status: 'Active',
      outstandingAmount: '€100',
      paymentType: 'Credit Card',
      lastPaymentDate: '2023-01-01',
      membershipExpiryDate: '2024-01-01',
    },
    // Add more data as needed
  ];

  const summaryColumns = [
    {
      dataIndex: "batchName",
      title: "Batch Name",
      ellipsis: true,
      width: 150,
    },
    {
      dataIndex: "batchDate",
      title: "Batch Date",
      ellipsis: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      width: 150,
    },
    {
      dataIndex: "Count",
      title: "Count",
      ellipsis: true,
      width: 100,
    },
  ];

  const summaryData = [
    {
      key: "1",
      batchName: "Batch A",
      batchDate: "2024-03-01",
      batchStatus: "Draft",
      createdAt: "2024-02-28",
      createdBy: "Admin",
      Count: 25,
    },
     ];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeKey, setactiveKey] = useState(1);

  return (
    <Drawer
      title="Reminders"
      placement="right"
      width={1200}
      onClose={onClose}
      open={isOpen}
      footer={
        <>
          <Button onClick={onClose} className="butn secoundry-btn">
            Cancel
          </Button>
          <Button className="butn primary-btn">Run</Button>
        </>
      }
    >
      <div className='reminder-gride'>
        {/* INPUTS AT THE TOP, OUTSIDE TABS */}
        <div className="d-flex gap-2 mb-3">
          <div style={{ width: '50%' }}>
            <label className='custom-label'>Batch Name</label>
          <Input placeholder="Batch A" style={{}} disabled={true} value={"Batch A"} />
    
          </div>
          
          <div style={{ width: '50%' }}>
            <label className='custom-label'>Batch Name</label>
          <Input placeholder="2024-03-01" style={{  }} disabled={true} value={"2024-03-01" } />
          {/* <Input placeholder="Draft" style={{ width: 200 }} disabled={true} />
          <Input placeholder="25" style={{ width: 200 }} disabled={true} /> */}
          </div>
        </div>
        <div className="d-flex gap-2 mb-3">
        <div style={{ width: '50%' }}>
            <label className='custom-label'>Batch Status</label>
          <Input placeholder="Batch A" style={{}} disabled={true} value={"Draft"} />
          </div>
        <div style={{ width: '50%' }}>
            <label className='custom-label'>Count</label>
          <Input placeholder="" style={{}} disabled={true} value={"25"} />
          </div>
        </div>
        <Tabs
          defaultActiveKey={String(activeKey)}
          activeKey={String(activeKey)}
          onChange={(key) => setactiveKey(Number(key))}
          tabBarExtraContent={
            activeKey > 1 && (
              <>
                <Button className="butn secoundry-btn me-2 mb-2" onClick={() => setIsModalOpen(true)}>
                  + Add Member
                </Button>
                <Button className="butn secoundry-btn me-2 mb-2" onClick={() => setIsModalOpen(true)}>
                  Exclude Member
                </Button>
                <MyMenu 
                                items={[
                                  {
                                      key: '2',
                                      label: 'Export as CSV',
                                      icon: <BsFiletypeXls style={{
                                          fontSize: "12px",
                                          marginRight: "10px",
                                          color: "var(--app-brand-primary)",
                                        }} />,
                                        onClick: () => {
                                          downloadCSV()
                                        }
                                  },
                                  {
                                      key: '1',
                                      label: 'Export as CSV',
                                      icon: <BsFiletypeXls style={{
                                          fontSize: "12px",
                                          marginRight: "10px",
                                          color: "var(--app-brand-primary)",
                                        }} />,
                                  }
                              ]} />
              </>
            )
          }
        >
          <TabPane tab="Summary" key="1">
            <div className="mt-4">
              <Table columns={summaryColumns} dataSource={summaryData} />
            </div>
          </TabPane>
          <TabPane tab="Reminder 1" key="2">
            <div className="mt-4">
              <Table rowSelection={{ type: "checkbox" }} columns={columns} dataSource={data} />
            </div>
          </TabPane>
          <TabPane tab="Reminder 2" key="3">
            <div className="mt-4">
              <Table rowSelection={{ type: "checkbox" }} columns={columns} dataSource={data} />
            </div>
          </TabPane>
          <TabPane tab="Reminder 3" key="4">
            <div className="mt-4">
              <Table rowSelection={{ type: "checkbox" }} columns={columns} dataSource={data} />
            </div>
          </TabPane>
        </Tabs>
      </div>

      <Modal
        className="right-modal"
        open={isModalOpen}
        title="Add Member"
        onOk={() => setIsModalOpen(false)}
        onCancel={() => setIsModalOpen(false)}
      >
        <MySelect isSimple={true} />
      </Modal>
    </Drawer>

  );
}

export default TrigerReminderDrawer;
