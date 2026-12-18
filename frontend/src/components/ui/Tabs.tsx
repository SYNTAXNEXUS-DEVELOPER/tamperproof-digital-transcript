import React from 'react';
import { motion } from 'motion/react';
import { spring } from '../../motion';
import './ui.css';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
}

export const Tabs: React.FC<TabsProps> = ({ items, activeId, onChange }) => {
  return (
    <div className="vt-tabs" role="tablist">
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`vt-tab ${isActive ? 'vt-tab-active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className="vt-pill vt-pill-neutral tabular-nums" style={{ padding: '1px 7px' }}>
                {item.count}
              </span>
            )}
            {isActive && (
              <motion.span
                layoutId="vt-tab-ink"
                className="vt-tab-ink"
                transition={spring.snappy}
              />
            )}
          </button>
        );
      })}
    </div>
  );
};
