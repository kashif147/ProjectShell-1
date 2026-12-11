import React, { useState, useEffect, useRef } from "react";
import {
  Card,
  Button,
  Space,
  Table,
  Tag,
  Divider,
} from "antd";
import { Tooltip } from "../../ui/tooltip";
import { dialog } from "../../ui/dialogs";
import { message } from "../../ui/feedback";
import MyAlert from "../../component/common/MyAlert";
import MyTable from "../../component/common/MyTable";
import ProductDrawer from "./components/PricingForm";

import axios from "axios";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  DollarOutlined,
  CalendarOutlined,
  EyeOutlined,
  SaveOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import MyDrawer from "../../component/common/MyDrawer";
import ProductForm from "./components/ProductDrawer";
// import PricingForm from "./components/PricingForm";
import {
  getAllProductTypes,
  createProductType,
  updateProductType,
  deleteProductType,
  createPricing,
  updatePricing,
  getPricingHistory,
} from "../../features/ProductTypesSlice";
import { getAllProducts } from "../../features/ProductsSlice";
import { getProductTypesWithProducts } from "../../features/ProducttypeWithProducts";
import "../../styles/ProductManagement.css";
import "../../styles/Configuration.css";
import {
  deleteFtn,
  insertDataFtn,
  updateFtn,
  convertSandToEuro,
} from "../../utils/Utilities";
import PricingDrawer from "./components/PricingForm";

const DESCRIPTION_PREVIEW_LENGTH = 500;

const truncateDescription = (text) => {
  const value = String(text || "");
  if (value.length <= DESCRIPTION_PREVIEW_LENGTH) return value;
  return `${value.slice(0, DESCRIPTION_PREVIEW_LENGTH)}...`;
};

const DescriptionPreview = ({ text }) => {
  if (!text) return null;
  const truncated = truncateDescription(text);
  return (
    <Tooltip title={truncated.length < text.length ? text : undefined}>
      <div className="text-muted small product-description-preview">{truncated}</div>
    </Tooltip>
  );
};

const ProductTypesManagement = () => {
  const dispatch = useDispatch();
  const { productTypes } = useSelector((state) => state.productTypes);
  const { allProducts } = useSelector((state) => state.products);
  const { data, loading, error } = useSelector(
    (state) => state.productTypesWithProducts
  );
  console.log(data, "product");
  const [isProductTypeDrawerOpen, setIsProductTypeDrawerOpen] = useState(false);
  const [isProductDrawerOpen, setIsProductDrawerOpen] = useState(false);
  const [isPricingDrawerOpen, setIsPricingDrawerOpen] = useState(false);
  const [editingProductType, setEditingProductType] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingPricing, setEditingPricing] = useState(null);
  const [selectedProductType, setSelectedProductType] = useState(null);
  const [pricingFormMethods, setPricingFormMethods] = useState(null);
  const [productActionLoading, setProductActionLoading] = useState(false);

  useEffect(() => {
    dispatch(getProductTypesWithProducts());
  }, [dispatch]);

  const handleCreateProductType = () => {
    setEditingProductType(null);
    setIsProductTypeDrawerOpen(true);
  };

  const handleEditProductType = (productType) => {
    setEditingProductType(productType);
    setIsProductTypeDrawerOpen(true);
  };

  const handleCreateProduct = (productType) => {
    setSelectedProductType(productType);
    setEditingProduct(null);
    setIsProductDrawerOpen(true);
  };

  const handleEditProduct = (product, productType) => {
    setSelectedProductType(productType);
    setEditingProduct(product);
    setIsProductDrawerOpen(true);
  };

  const handleCreatePricing = (product, productType) => {
    setSelectedProductType(productType);
    setEditingProduct(product);
    setEditingPricing(product);
    setIsPricingDrawerOpen(true);
  };

  const handleEditPricing = (pricing, productType) => {
    setSelectedProductType(productType);
    setEditingPricing(pricing);
    setIsPricingDrawerOpen(true);
  };

  const handleDeleteProductType = (productTypeId) => {
    dialog.confirm({
      title: "Delete Product Type",
      content:
        "Are you sure you want to delete this product type? This action cannot be undone.",
      okText: "Delete",
      okType: "danger",
      cancelText: "Cancel",
      onOk: () => {
        return new Promise((resolve, reject) => {
          deleteFtn(
            `${process.env.REACT_APP_POLICY_SERVICE_URL}/product-types/${productTypeId}`,
            async () => {
              await dispatch(getProductTypesWithProducts());
              resolve();
            }
          ).catch(reject);
        });
      },
    });
  };

  const handleDeleteBoth = async (productTypeId) => {
    try {
      const token = localStorage.getItem("token");

      // custom delete function (no default notifications)
      const deleteRequest = (url) =>
        axios.delete(url, {
          headers: { Authorization: `Bearer ${token}` },
        });

      // delete pricing first
      if (productTypeId?.currentPricing?.id) {
        await deleteRequest(
          `${process.env.REACT_APP_POLICY_SERVICE_URL}/pricing/${productTypeId.currentPricing.id}`
        );
      }

      // then delete product
      await deleteRequest(
        `${process.env.REACT_APP_POLICY_SERVICE_URL}/products/${productTypeId?._id}`
      );

      // refresh after both are done
      dispatch(getProductTypesWithProducts());

      // ✅ show success
      MyAlert(
        "success",
        "Deleted",
        "Product and pricing deleted successfully!"
      );
    } catch (err) {
      MyAlert("error", "Error", "Failed to delete product or pricing.");
    }
  };

  const handleDeleteProduct = (productTypeId) => {
    dialog.confirm({
      title: "Delete Product Type",
      content:
        "Are you sure you want to delete this product type? This action cannot be undone.",
      okText: "Delete",
      okType: "danger",
      cancelText: "Cancel",
      onOk: async () => {
        await handleDeleteBoth(productTypeId, dispatch);
      },
    });
  };

  const productTypeColumns = [
    {
      title: "Product Type",
      dataIndex: "name",
      key: "name",
      width: 280,
      render: (text, record) => (
        <div>
          <div className="font-weight-bold">{text}</div>
          <DescriptionPreview text={record.description} />
        </div>
      ),
      sorter: { compare: (a, b) => (a.name || "").localeCompare(b.name || "") },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (text, rec) => {
        return (
          <Tag color={rec?.isActive ? "green" : "red"}>
            {rec?.isActive ? "Active" : "Inactive"}
          </Tag>
        );
      },
    },
    {
      title: "Products Count",
      dataIndex: "products",
      key: "productsCount",
      render: (products) => products?.length || 0,
      width: 150,
    },
    {
      title: "Created",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (date, record) => (
        <div>
          <div className="font-weight-bold">
            {date ? new Date(date).toLocaleDateString() : "-"}
          </div>
          <div className="text-muted small">
            {date ? new Date(date).toLocaleTimeString() : ""}
          </div>
          <div className="text-muted small">
            by {record.createdBy || "Unknown"}
            by {"Unknown"}
          </div>
        </div>
      ),
      sorter: {
        compare: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
      },
    },
    {
      title: "Last Updated",
      dataIndex: "updatedAt",
      key: "updatedAt",
      render: (date, record) => (
        <div>
          <div className="font-weight-bold">
            {date ? new Date(date).toLocaleDateString() : "-"}
          </div>
          <div className="text-muted small">
            {date ? new Date(date).toLocaleTimeString() : ""}
          </div>
          <div className="text-muted small">
            by {record.updatedBy || "Unknown"}
          </div>
        </div>
      ),
      sorter: {
        compare: (a, b) => new Date(a.updatedAt) - new Date(b.updatedAt),
      },
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space>
          <Tooltip title="Add Product">
            <Button
              style={{ backgroundColor: "var(--app-brand-primary)", color: "white" }}
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => handleCreateProduct(record)}
            />
          </Tooltip>
          <Tooltip title="Edit Product Type">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => handleEditProductType(record)}
            />
          </Tooltip>
          <Tooltip title="Delete Product Type">
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleDeleteProductType(record._id)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  const createProductWithPricing = async (data, selectedProductType) => {
    try {
      const token = localStorage.getItem("token");
      // 1️⃣ Create Product
      const productRes = await axios.post(
        `${process.env.REACT_APP_POLICY_SERVICE_URL}/products`,
        {
          name: data?.name,
          code: data?.code,
          description: data?.description,
          productTypeId: selectedProductType?._id,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const prodid = productRes.data?.data?._id;
      if (!prodid) throw new Error("Product ID missing from response");

      // 2️⃣ Create Pricing
      await axios.post(
        `${process.env.REACT_APP_POLICY_SERVICE_URL}/pricing`,
        {
          effectiveFrom: data?.effectiveFrom,
          effectiveTo: data?.effectiveTo,
          status: data?.status,
          currency: data?.currency,
          productId: prodid,
          productId: prodid,
          memberPrice:
            selectedProductType?.name === "Membership"
              ? undefined
              : data?.memberPrice,
          nonMemberPrice:
            selectedProductType?.name === "Membership"
              ? undefined
              : data?.nonMemberPrice,
          price:
            selectedProductType?.name === "Membership"
              ? data?.memberPrice
              : undefined,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      // ✅ Single success notification
      MyAlert("success", "Product and Pricing created successfully ✅");
      dispatch(getProductTypesWithProducts());
      return true;
    } catch (error) {
      console.error("❌ Error creating product/pricing:", error);
      // ❌ Single error notification
      MyAlert(
        "error",
        error?.response?.data?.message || "Failed to create product or pricing"
      );
      return false;
    }
  };

  const updateProductWithPricing = async (data, product) => {
    try {
      const token = localStorage.getItem("token");

      // 1. Update Product
      await axios.put(
        `${process.env.REACT_APP_POLICY_SERVICE_URL}/products/${product._id}`,
        {
          name: data?.name,
          code: data?.code,
          description: data?.description,
          status: data?.status,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // 2. Update Pricing (if exists)
      if (product.currentPricing?._id) {
        await axios.put(
          `${process.env.REACT_APP_POLICY_SERVICE_URL}/pricing/${product.currentPricing._id}`,
          {
            currency: data?.currency,
            effectiveFrom: data?.effectiveFrom,
            effectiveTo: data?.effectiveTo,
            status: data?.status,
            price:
              selectedProductType?.name === "Membership"
                ? data?.memberPrice
                : undefined,
            memberPrice:
              selectedProductType?.name === "Membership"
                ? undefined
                : data?.memberPrice,
            nonMemberPrice:
              selectedProductType?.name === "Membership"
                ? undefined
                : data?.nonMemberPrice,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }

      MyAlert("success", "Product and Pricing updated successfully ✅");
      dispatch(getProductTypesWithProducts());
      return true;
    } catch (error) {
      console.error("❌ Error updating product/pricing:", error);
      MyAlert(
        "error",
        error?.response?.data?.message || "Failed to update product or pricing"
      );
      return false;
    }
  };

  const getProductColumns = (productType) => {
    const baseColumns = [
      {
        title: "Product Name",
        dataIndex: "name",
        key: "name",
        width: 520,
        render: (text, record) => (
          <div>
            <div className="font-weight-bold">{text}</div>
            <DescriptionPreview text={record?.description} />
          </div>
        ),
        sorter: (a, b) => (a.name || "").localeCompare(b.name || ""),
      },
      {
        title: "Code",
        dataIndex: "code",
        key: "code",
        width: 90,
        sorter: (a, b) => (a.code || "").localeCompare(b.code || ""),
      },
      {
        title: "Status",
        dataIndex: "status",
        key: "status",
        width: 90,
        render: (status) => (
          <Tag color={status ? "green" : "red"}>
            {status ? "Active" : "Inactive"}
          </Tag>
        ),
        sorter: (a, b) => {
          const aStatus = a.status ? 1 : 0;
          const bStatus = b.status ? 1 : 0;
          return aStatus - bStatus;
        },
      },
    ];

    // Add price columns based on product type
    if (productType?.name === "Membership") {
      baseColumns.push({
        title: "Price",
        dataIndex: "price",
        key: "price",
        width: 110,
        render: (_, record) => {
          const currency = record?.currentPricing?.currency;
          let price = record?.currentPricing?.price;
          price = convertSandToEuro(price);
          const currencyStr = String(currency || "").toUpperCase();
          const symbol =
            currencyStr === "EUR" ? "€" : currencyStr === "USD" ? "€" : "";
          return price != null ? `${symbol}${price}.00` : "-";
        },
        sorter: (a, b) => {
          const aPrice = convertSandToEuro(a?.currentPricing?.price) || 0;
          const bPrice = convertSandToEuro(b?.currentPricing?.price) || 0;
          return aPrice - bPrice;
        },
      });
    } else {
      baseColumns.push(
        {
          title: "Member Price",
          dataIndex: "memberPrice",
          key: "memberPrice",
          width: 110,
          render: (_, record) => {
            const currency = record?.currentPricing?.currency;
            let price = record?.currentPricing?.memberPrice;
            price = convertSandToEuro(price);
            const currencyStr = String(currency || "").toUpperCase();
            const symbol =
              currencyStr === "EUR" ? "€" : currencyStr === "USD" ? "€" : "";
            return price != null ? `${symbol}${price}.00` : "-";
          },
          sorter: (a, b) => {
            const aPrice =
              convertSandToEuro(a?.currentPricing?.memberPrice) || 0;
            const bPrice =
              convertSandToEuro(b?.currentPricing?.memberPrice) || 0;
            return aPrice - bPrice;
          },
        },
        {
          title: "Non-Member Price",
          dataIndex: "nonMemberPrice",
          key: "nonMemberPrice",
          width: 120,
          render: (_, record) => {
            const currency = record?.currentPricing?.currency;
            let price = record?.currentPricing?.nonMemberPrice;
            price = convertSandToEuro(price);
            const currencyStr = String(currency || "").toUpperCase();
            const symbol =
              currencyStr === "EUR" ? "€" : currencyStr === "USD" ? "€" : "";

            return price != null ? `${symbol}${price}.00` : "-";
          },
          sorter: (a, b) => {
            const aPrice =
              convertSandToEuro(a?.currentPricing?.nonMemberPrice) || 0;
            const bPrice =
              convertSandToEuro(b?.currentPricing?.nonMemberPrice) || 0;
            return aPrice - bPrice;
          },
        }
      );
    }
    // Add remaining columns
    baseColumns.push({
      title: "Actions",
      key: "actions",
      width: 110,
      render: (_, record, index, productType) => (
        <Space>
          <Tooltip title="Manage Pricing">
            <Button
              size="small"
              icon={<DollarOutlined />}
              onClick={() => handleCreatePricing(record, productType)}
            />
          </Tooltip>
          <Tooltip title="Edit Product1">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => handleEditProduct(_, productType)}
            />
          </Tooltip>
          <Tooltip title="Delete Product">
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleDeleteProduct(record)}
            />
          </Tooltip>
        </Space>
      ),
    });

    return baseColumns;
  };

  const renderProductTypesTable = () => (
    <Card title="Product Types" className="theme-card">
      <div style={{ marginBottom: 16 }}>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={handleCreateProductType}
          style={{ backgroundColor: "var(--app-brand-primary)", color: "white" }}
        >
          Add Product Type
        </Button>
      </div>
      <div className="main-table-scroll-container">
        <MyTable
          columns={productTypeColumns}
          dataSource={data || []}
          loading={loading}
          selection={false}
          defaultSortField="name"
          defaultSortOrder="ascend"
          scroll={{ x: "max-content", y: 590 }}
          expandable={{
            expandedRowRender: (record) => (
              <div className="expanded-content-container">
                Products in {record.name}
                <Table
                  columns={getProductColumns(record).map((col) => ({
                    ...col,
                    title: col.title,
                    render:
                      col.title === "Actions"
                        ? (text, productRecord) =>
                            col.render(text, productRecord, null, record)
                        : col.render,
                  }))}
                  dataSource={record?.products || []}
                  rowKey="id"
                  pagination={false}
                  size="small"
                  scroll={
                    record?.products?.length > 0
                      ? { x: "max-content" }
                      : undefined
                  }
                  // Also apply to the inner table if needed
                  components={{
                    header: {
                      cell: (props) => (
                        <th
                          {...props}
                          style={{
                            backgroundColor: "var(--app-brand-primary)",
                            color: "white",
                            ...props.style,
                          }}
                        />
                      ),
                    },
                  }}
                />
                <div style={{ marginTop: 16 }}>
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => handleCreateProduct(record)}
                  >
                    Add Product to {record.name}
                  </Button>
                </div>
              </div>
            ),
            rowExpandable: () => true,
          }}
        />
      </div>
    </Card>
  );

  return (
    <div className="product-management-container">
      <div className="page-header">
        <h2>Product Management</h2>
        <p>Manage product types, products, and pricing for your organization</p>
      </div>

      {renderProductTypesTable()}

      {/* Product Type Form Drawer */}
      <MyDrawer
        title={
          editingProductType ? "Edit Product Type" : "Add New Product Type"
        }
        open={isProductTypeDrawerOpen}
        onClose={() => setIsProductTypeDrawerOpen(false)}
        width={800}
        extra={
          <Space>
            {/* <Button onClick={() => setIsProductTypeDrawerOpen(false)}>
              Cancel
            </Button> */}
            <Button
              type="primary"
              className="butn primary-btn"
              onClick={() => {
                // This will be handled by the form's submit
                const form = document.getElementById("product-type-form");
                if (form) {
                  const submitEvent = new Event("submit", {
                    bubbles: true,
                    cancelable: true,
                  });
                  form.dispatchEvent(submitEvent);
                }
              }}
            >
              {editingProductType
                ? "Update Product Type"
                : "Create Product Type"}
            </Button>
          </Space>
        }
      >
        <div className="drawer-main-container">
          <ProductForm
            product={editingProductType}
            onClose={() => setIsProductTypeDrawerOpen(false)}
            onSubmit={(data) => {
              if (editingProductType) {
                updateFtn(
                  process.env.REACT_APP_POLICY_SERVICE_URL,
                  `/product-types/${editingProductType?._id}`,
                  data,
                  () => {
                    dispatch(getProductTypesWithProducts());
                  }
                );
              } else {
                // dispatch(createProductType(data));

                insertDataFtn(
                  process.env.REACT_APP_POLICY_SERVICE_URL,
                  "/product-types",
                  data,
                  "Product Type Created Successfully",
                  "Product Type Creation Failed",
                  () => {
                    dispatch(getProductTypesWithProducts());
                  }
                );
              }
              // setIsProductTypeDrawerOpen(false);
            }}
          />
        </div>
      </MyDrawer>

      {/* Product Form Drawer */}
      <MyDrawer
        title={editingProduct ? "Edit Product" : "Add New Product"}
        open={isProductDrawerOpen}
        onClose={() => {
          setIsProductDrawerOpen(false);
          setEditingProduct(null);
        }}
        width={800}
        extra={
          <Space>
            {/* <Button onClick={() => setIsProductDrawerOpen(false)}>
              Cancel
            </Button> */}
            <Button
              type="primary"
              className="butn primary-btn"
              loading={productActionLoading}
              onClick={() => {
                // This will be handled by the form's submit
                const form = document.getElementById("product-form");
                if (form) {
                  const submitEvent = new Event("submit", {
                    bubbles: true,
                    cancelable: true,
                  });
                  form.dispatchEvent(submitEvent);
                }
              }}
            >
              {editingProduct ? "Update Product" : "Create Product"}
            </Button>
          </Space>
        }
      >
        <div className="drawer-main-container">
          <ProductForm
            product={editingProduct}
            productType={selectedProductType}
            onClose={() => setIsProductDrawerOpen(false)}
            onSubmit={async (data) => {
              setProductActionLoading(true);
              try {
                if (editingProduct) {
                  await updateProductWithPricing(data, editingProduct);
                } else {
                  await createProductWithPricing(data, selectedProductType);
                }
              } finally {
                setProductActionLoading(false);
              }
              // setIsProductDrawerOpen(false);
            }}
          />
        </div>
      </MyDrawer>

      {/* Pricing Form Drawer */}
      <PricingDrawer
        open={isPricingDrawerOpen}
        onClose={() => setIsPricingDrawerOpen(false)}
        product={editingPricing}
        productType={selectedProductType}
        onSubmit={() => dispatch(getProductTypesWithProducts())}
        destroyOnClose
      />
      {/* <MyDrawer
        title={editingPricing ? "Edit Pricing" : "Add New Pricing"}
        open={isPricingDrawerOpen}
        onClose={() => setIsPricingDrawerOpen(false)}
        width={900}
        extra={
          <Space>
            <Button
              onClick={() => setIsPricingDrawerOpen(false)}
              disabled={pricingFormMethods?.loading}
              icon={<CloseOutlined />}
            >
              Cancel
            </Button>
            <Button
              type="primary"
              onClick={() => pricingFormMethods?.handleSubmit()}
              loading={pricingFormMethods?.loading}
              icon={<SaveOutlined />}
            >
              {editingPricing ? "Update Pricing" : "Create Pricing"}
            </Button>
          </Space>
        }
      >
        <div className="drawer-main-container">
          <PricingForm
            productType={selectedProductType}
            product={editingProduct}
            pricing={editingPricing}
            onClose={() => setIsPricingDrawerOpen(false)}
            onSubmit={(data) => {
               console.log(data, "pricing data")
              setIsPricingDrawerOpen(false);
            }}
            onRef={setPricingFormMethods}
          />
        </div>
      </MyDrawer> */}
    </div>
  );
};

export default ProductTypesManagement;
