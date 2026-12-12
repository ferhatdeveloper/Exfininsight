import { useState, useEffect } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Label } from '@/app/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Calendar } from '@/app/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/components/ui/popover';
import { Badge } from '@/app/components/ui/badge';
import { Filter, X, Calendar as CalendarIcon, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';

export interface FilterConfig {
  id: string;
  label: string;
  type: 'date-range' | 'select' | 'multi-select' | 'text';
  options?: string[];
  value?: any;
}

interface GlobalFiltersProps {
  filters: FilterConfig[];
  onFiltersChange: (filters: Record<string, any>) => void;
}

export function GlobalFilters({ filters, onFiltersChange }: GlobalFiltersProps) {
  const [activeFilters, setActiveFilters] = useState<Record<string, any>>({});
  const [dateRange, setDateRange] = useState<{ from: Date | undefined; to: Date | undefined }>({
    from: undefined,
    to: undefined,
  });
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    onFiltersChange(activeFilters);
  }, [activeFilters, onFiltersChange]);

  const handleFilterChange = (filterId: string, value: any) => {
    setActiveFilters(prev => ({
      ...prev,
      [filterId]: value
    }));
  };

  const clearFilter = (filterId: string) => {
    setActiveFilters(prev => {
      const newFilters = { ...prev };
      delete newFilters[filterId];
      return newFilters;
    });
  };

  const clearAllFilters = () => {
    setActiveFilters({});
    setDateRange({ from: undefined, to: undefined });
  };

  const activeFilterCount = Object.keys(activeFilters).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-semibold">Global Filters</h3>
          {activeFilterCount > 0 && (
            <Badge variant="default">{activeFilterCount} active</Badge>
          )}
        </div>
        {activeFilterCount > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={clearAllFilters}
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Clear All
          </Button>
        )}
      </div>

      <Card className="p-4">
        <div className="space-y-4">
          {filters.map((filter) => (
            <div key={filter.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor={filter.id}>{filter.label}</Label>
                {activeFilters[filter.id] && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => clearFilter(filter.id)}
                    className="h-6 px-2"
                  >
                    <X className="w-3 h-3" />
                  </Button>
                )}
              </div>

              {filter.type === 'date-range' && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-full justify-start text-left font-normal"
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dateRange.from ? (
                        dateRange.to ? (
                          <>
                            {format(dateRange.from, 'LLL dd, y')} -{' '}
                            {format(dateRange.to, 'LLL dd, y')}
                          </>
                        ) : (
                          format(dateRange.from, 'LLL dd, y')
                        )
                      ) : (
                        <span>Pick a date range</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="range"
                      selected={{
                        from: dateRange.from,
                        to: dateRange.to,
                      }}
                      onSelect={(range) => {
                        setDateRange({ from: range?.from, to: range?.to });
                        if (range?.from && range?.to) {
                          handleFilterChange(filter.id, {
                            from: range.from,
                            to: range.to
                          });
                        }
                      }}
                      numberOfMonths={2}
                    />
                  </PopoverContent>
                </Popover>
              )}

              {filter.type === 'select' && filter.options && (
                <Select
                  value={activeFilters[filter.id] || ''}
                  onValueChange={(value) => handleFilterChange(filter.id, value)}
                >
                  <SelectTrigger id={filter.id}>
                    <SelectValue placeholder={`Select ${filter.label.toLowerCase()}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {filter.options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {filter.type === 'multi-select' && filter.options && (
                <div className="space-y-2">
                  <Select
                    value=""
                    onValueChange={(value) => {
                      const current = activeFilters[filter.id] || [];
                      if (!current.includes(value)) {
                        handleFilterChange(filter.id, [...current, value]);
                      }
                    }}
                  >
                    <SelectTrigger id={filter.id}>
                      <SelectValue placeholder={`Select ${filter.label.toLowerCase()}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {filter.options.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  
                  {activeFilters[filter.id]?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {activeFilters[filter.id].map((value: string) => (
                        <Badge key={value} variant="secondary">
                          {value}
                          <button
                            onClick={() => {
                              const updated = activeFilters[filter.id].filter((v: string) => v !== value);
                              if (updated.length > 0) {
                                handleFilterChange(filter.id, updated);
                              } else {
                                clearFilter(filter.id);
                              }
                            }}
                            className="ml-1"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Active Filters Summary */}
      {activeFilterCount > 0 && (
        <Card className="p-3 bg-accent/50">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">Active:</span>
            {Object.entries(activeFilters).map(([key, value]) => {
              const filter = filters.find(f => f.id === key);
              if (!filter) return null;

              let displayValue = value;
              if (filter.type === 'date-range' && value.from && value.to) {
                displayValue = `${format(value.from, 'MMM d')} - ${format(value.to, 'MMM d')}`;
              } else if (Array.isArray(value)) {
                displayValue = value.join(', ');
              }

              return (
                <Badge key={key} variant="default">
                  {filter.label}: {displayValue}
                  <button
                    onClick={() => clearFilter(key)}
                    className="ml-2"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

// Predefined filter configurations
export const DEFAULT_FILTERS: FilterConfig[] = [
  {
    id: 'dateRange',
    label: 'Date Range',
    type: 'date-range',
  },
  {
    id: 'company',
    label: 'Company',
    type: 'select',
    options: ['Company A', 'Company B', 'Company C'],
  },
  {
    id: 'category',
    label: 'Category',
    type: 'multi-select',
    options: ['Sales', 'Marketing', 'Finance', 'Operations'],
  },
  {
    id: 'region',
    label: 'Region',
    type: 'multi-select',
    options: ['North', 'South', 'East', 'West'],
  },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: ['Active', 'Inactive', 'Pending'],
  },
];
