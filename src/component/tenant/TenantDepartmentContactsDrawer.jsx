import React from "react";
import { Drawer } from "../../ui/drawer";
import TenantDepartmentContactsPanel from "./TenantDepartmentContactsPanel";
import "../../styles/TenantManagement.css";

const TenantDepartmentContactsDrawer = ({
  open,
  onClose,
  tenantId,
  department,
  useCurrentTenant = false,
  showInactive = false,
}) => {
  if (!department?._id) return null;

  const departmentLabel = [department.name, department.code]
    .filter(Boolean)
    .join(" · ");

  return (
    <Drawer
      className="tenant-form-drawer tenant-department-contacts-list-drawer"
      title="Department contacts"
      subtitle={departmentLabel}
      // Wider exception: the contacts table needs ~1000px (it scrolled sideways at 920 and 880 on DEV).
      width={1000}
      zIndex={1100}
      open={open}
      onClose={onClose}
      destroyOnClose
      push={false}
      maskClosable
    >
      <div className="drawer-main-cntainer">
        <TenantDepartmentContactsPanel
          tenantId={tenantId}
          departmentId={department._id}
          departmentName={department.name}
          useCurrentTenant={useCurrentTenant}
          showInactive={showInactive}
        />
      </div>
    </Drawer>
  );
};

export default TenantDepartmentContactsDrawer;
