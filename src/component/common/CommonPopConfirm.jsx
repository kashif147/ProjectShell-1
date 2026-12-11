// components/CommonPopConfirm.js
import React from 'react';
import { PopConfirm } from '../../ui/popconfirm';

const CommonPopConfirm = ({
    title = "Are you sure?",
    description,
    onConfirm,
    onCancel,
    children,
    okText = "Confirm",
    cancelText = "Cancel",
    placement = "top",
}) => {
    return (
        <PopConfirm
            title={title}
            description={description}
            onConfirm={onConfirm}
            onCancel={onCancel}
            okText={okText}
            cancelText={cancelText}
            placement={placement}
        >
            {children}
        </PopConfirm>
    );
};

export default CommonPopConfirm;
