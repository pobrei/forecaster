'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  trend?: string;
  trendDirection?: 'up' | 'down' | 'neutral';
  color?: 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'gray';
  className?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}

const colorVariants = {
  red: 'text-[var(--accent)]',
  blue: 'text-[var(--meteo-rain)]',
  green: 'text-[var(--meteo-tail)]',
  yellow: 'text-[var(--meteo-cross)]',
  purple: 'text-[var(--meteo-night)]',
  gray: 'text-[var(--muted)]',
};

const trendIcons = {
  up: <TrendingUp className="h-3 w-3" />,
  down: <TrendingDown className="h-3 w-3" />,
  neutral: <Minus className="h-3 w-3" />,
};

const trendColors = {
  up: 'text-[var(--meteo-tail)]',
  down: 'text-[var(--accent)]',
  neutral: 'text-[var(--muted)]',
};

export function MetricCard({
  icon,
  label,
  value,
  trend,
  trendDirection = 'neutral',
  color = 'gray',
  className,
  onClick,
  style,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        'border border-[var(--line-strong)] bg-[var(--bg)] p-4 transition-colors font-mono tabular-nums',
        onClick && 'cursor-pointer hover:border-[var(--ink)] hover:bg-[var(--surface)]',
        className
      )}
      onClick={onClick}
      style={style}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--muted)] truncate">
          {label}
        </span>
        <span className={cn('shrink-0', colorVariants[color])}>{icon}</span>
      </div>

      <p className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink)] mt-2 font-sans">
        {value}
      </p>

      {trend && (
        <div
          className={cn(
            'mt-2 flex items-center gap-1 text-[10px]',
            trendColors[trendDirection]
          )}
        >
          {trendIcons[trendDirection]}
          <span>{trend}</span>
        </div>
      )}
    </div>
  );
}

interface MetricGridProps {
  metrics: Array<Omit<MetricCardProps, 'className'>>;
  className?: string;
}

export function MetricGrid({ metrics, className }: MetricGridProps) {
  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3', className)}>
      {metrics.map((metric, index) => (
        <MetricCard key={index} {...metric} />
      ))}
    </div>
  );
}
