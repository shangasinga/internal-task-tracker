// src/pages/Suppliers.jsx
import { useState } from 'react';
import { PlusIcon, FunnelIcon } from '@heroicons/react/24/outline';
import SupplierRating from '../components/SupplierRating';

const Suppliers = () => {
  const [searchQuery, setSearchQuery] = useState('');

  const suppliers = [
    { id: 'S-1001', name: 'Tech Supplies Inc.', contact: 'John Smith', email: 'john@techsupplies.com', phone: '(555) 123-4567', rating: 4.8, orders: 42, lastOrder: '2023-06-15' },
    { id: 'S-1002', name: 'Office Solutions Ltd.', contact: 'Sarah Johnson', email: 'sarah@officesol.com', phone: '(555) 987-6543', rating: 4.5, orders: 28, lastOrder: '2023-06-12' },
    { id: 'S-1003', name: 'Industrial Parts Co.', contact: 'Michael Brown', email: 'michael@indparts.com', phone: '(555) 456-7890', rating: 4.2, orders: 35, lastOrder: '2023-06-10' },
    { id: 'S-1004', name: 'Global Electronics', contact: 'Emily Davis', email: 'emily@globalelec.com', phone: '(555) 234-5678', rating: 4.9, orders: 56, lastOrder: '2023-06-14' },
    { id: 'S-1005', name: 'Building Materials Corp', contact: 'Robert Wilson', email: 'robert@buildmaterials.com', phone: '(555) 345-6789', rating: 3.9, orders: 22, lastOrder: '2023-06-05' },
    { id: 'S-1006', name: 'Logistics Partners', contact: 'Jennifer Lee', email: 'jennifer@logipartners.com', phone: '(555) 567-8901', rating: 4.7, orders: 38, lastOrder: '2023-06-13' },
    { id: 'S-1007', name: 'Food Services Intl', contact: 'David Kim', email: 'david@foodservices.com', phone: '(555) 678-9012', rating: 4.0, orders: 19, lastOrder: '2023-05-28' },
    { id: 'S-1008', name: 'Medical Supplies Co', contact: 'Amanda Garcia', email: 'amanda@medsupplies.com', phone: '(555) 789-0123', rating: 4.6, orders: 47, lastOrder: '2023-06-16' },
  ];

  const filteredSuppliers = suppliers.filter(supplier => 
    supplier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    supplier.contact.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Suppliers</h1>
          <p className="mt-1 text-sm text-gray-500">Manage your supplier network and relationships</p>
        </div>
        <div className="flex space-x-3 mt-4 md:mt-0">
          <button className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50">
            <FunnelIcon className="h-5 w-5 mr-2" />
            Filter
          </button>
          <button className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700">
            <PlusIcon className="h-5 w-5 mr-2" />
            Add Supplier
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="max-w-md">
          <label htmlFor="supplier-search" className="block text-sm font-medium text-gray-700 mb-1">
            Search suppliers
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
              </svg>
            </div>
            <input
              type="text"
              id="supplier-search"
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent sm:text-sm"
              placeholder="Search by name or contact..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Suppliers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredSuppliers.map((supplier) => (
          <div key={supplier.id} className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden hover:shadow-md transition-shadow duration-300">
            <div className="p-5">
              <div className="flex items-start">
                <div className="bg-gray-200 border-2 border-dashed rounded-xl w-16 h-16" />
                <div className="ml-4">
                  <h3 className="text-lg font-medium text-gray-900">{supplier.name}</h3>
                  <SupplierRating rating={supplier.rating} />
                  <p className="mt-1 text-sm text-gray-500">{supplier.contact}</p>
                </div>
              </div>
              
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-500">Email</p>
                  <p className="text-sm font-medium text-gray-900 truncate">{supplier.email}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Phone</p>
                  <p className="text-sm font-medium text-gray-900">{supplier.phone}</p>
                </div>
              </div>
              
              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between">
                <div>
                  <p className="text-sm text-gray-500">Total Orders</p>
                  <p className="text-lg font-bold text-indigo-600">{supplier.orders}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Last Order</p>
                  <p className="text-sm font-medium text-gray-900">{supplier.lastOrder}</p>
                </div>
              </div>
            </div>
            
            <div className="bg-gray-50 px-5 py-3 flex justify-end">
              <button className="text-sm font-medium text-indigo-600 hover:text-indigo-500 mr-4">
                View Orders
              </button>
              <button className="text-sm font-medium text-gray-600 hover:text-gray-500">
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Suppliers;