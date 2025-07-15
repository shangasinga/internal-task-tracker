// src/pages/Dashboard.jsx
import { 
    ArrowTrendingUpIcon, 
    ShoppingCartIcon, 
    CheckCircleIcon,
    ExclamationTriangleIcon,
    CurrencyDollarIcon,
    UserGroupIcon
  } from '@heroicons/react/24/outline';
  import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
  
  const Dashboard = () => {
    // Stats data
    const stats = [
      { name: 'Total Orders', value: 142, icon: ShoppingCartIcon, change: '+12%', changeType: 'positive', color: 'bg-indigo-500' },
      { name: 'Pending Approvals', value: 8, icon: ExclamationTriangleIcon, change: '+3', changeType: 'negative', color: 'bg-amber-500' },
      { name: 'Completed Orders', value: 124, icon: CheckCircleIcon, change: '+18%', changeType: 'positive', color: 'bg-green-500' },
      { name: 'Cost Savings', value: '$42.8K', icon: CurrencyDollarIcon, change: '+5.2%', changeType: 'positive', color: 'bg-teal-500' },
      { name: 'Active Suppliers', value: 24, icon: UserGroupIcon, change: '+2', changeType: 'positive', color: 'bg-blue-500' },
      { name: 'Avg. Order Value', value: '$2,840', icon: ArrowTrendingUpIcon, change: '+8.3%', changeType: 'positive', color: 'bg-purple-500' },
    ];
  
    // Monthly spending data
    const spendingData = [
      { month: 'Jan', spend: 12500, budget: 15000 },
      { month: 'Feb', spend: 18900, budget: 15000 },
      { month: 'Mar', spend: 14200, budget: 15000 },
      { month: 'Apr', spend: 17800, budget: 15000 },
      { month: 'May', spend: 16200, budget: 15000 },
      { month: 'Jun', spend: 21000, budget: 15000 },
    ];
  
    // Category spending data
    const categoryData = [
      { name: 'IT Equipment', value: 35 },
      { name: 'Office Supplies', value: 25 },
      { name: 'Facilities', value: 15 },
      { name: 'Marketing', value: 12 },
      { name: 'Travel', value: 8 },
      { name: 'Other', value: 5 },
    ];
  
    const COLORS = ['#4F46E5', '#6366F1', '#818CF8', '#A5B4FC', '#C7D2FE', '#E0E7FF'];
  
    // Recent orders
    const recentOrders = [
      { id: 'PO-1001', supplier: 'Tech Supplies Inc.', date: '2023-06-15', amount: '$2,500', status: 'Delivered', items: 12 },
      { id: 'PO-1002', supplier: 'Office Solutions Ltd.', date: '2023-06-14', amount: '$1,200', status: 'Processing', items: 8 },
      { id: 'PO-1003', supplier: 'Industrial Parts Co.', date: '2023-06-12', amount: '$8,750', status: 'Approved', items: 24 },
      { id: 'PO-1004', supplier: 'Global Electronics', date: '2023-06-10', amount: '$3,420', status: 'Pending', items: 15 },
    ];
  
    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="mt-1 text-sm text-gray-500">Welcome back, Alex. Here's your procurement overview.</p>
          </div>
          <div className="mt-4 md:mt-0">
            <button className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500">
              Create New Order
            </button>
          </div>
        </div>
        
        {/* Stats */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {stats.map((stat) => (
            <div 
              key={stat.name} 
              className="bg-white overflow-hidden shadow rounded-xl border border-gray-100 hover:shadow-md transition-shadow duration-300"
            >
              <div className="p-4">
                <div className="flex items-center">
                  <div className={`p-2 rounded-lg ${stat.color} text-white`}>
                    <stat.icon className="h-6 w-6" />
                  </div>
                  <div className="ml-4">
                    <dt className="text-sm font-medium text-gray-500 truncate">{stat.name}</dt>
                    <dd className="mt-1 text-2xl font-semibold text-gray-900">{stat.value}</dd>
                  </div>
                </div>
                <div className={`mt-2 flex items-center text-xs font-medium ${
                  stat.changeType === 'positive' ? 'text-green-600' : 'text-red-600'
                }`}>
                  {stat.changeType === 'positive' ? (
                    <ArrowTrendingUpIcon className="h-4 w-4 mr-1" />
                  ) : (
                    <svg className="h-4 w-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  )}
                  {stat.change} from last month
                </div>
              </div>
            </div>
          ))}
        </div>
  
        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Spending Chart */}
          <div className="bg-white p-5 rounded-xl shadow border border-gray-100">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Monthly Spending vs Budget</h2>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={spendingData}
                  margin={{
                    top: 20,
                    right: 30,
                    left: 20,
                    bottom: 5,
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip 
                    formatter={(value) => [`$${value.toLocaleString()}`, 'Amount']}
                    labelFormatter={(label) => `Month: ${label}`}
                  />
                  <Legend />
                  <Bar dataKey="spend" name="Actual Spend" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="budget" name="Budget" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
  
          {/* Category Chart */}
          <div className="bg-white p-5 rounded-xl shadow border border-gray-100">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Spending by Category</h2>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value}%`, 'Percentage']} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
  
        {/* Recent Orders */}
        <div className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 flex justify-between items-center">
            <h2 className="text-lg font-medium text-gray-900">Recent Purchase Orders</h2>
            <button className="text-sm font-medium text-indigo-600 hover:text-indigo-500">
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Order ID</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Supplier</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50 transition-colors duration-150">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-indigo-600">
                      {order.id}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      <div className="flex items-center">
                        <div className="bg-gray-200 border-2 border-dashed rounded-xl w-8 h-8 mr-3" />
                        {order.supplier}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.date}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {order.items}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
                      {order.amount}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        order.status === 'Delivered' 
                          ? 'bg-green-100 text-green-800'
                          : order.status === 'Processing' 
                            ? 'bg-amber-100 text-amber-800'
                            : order.status === 'Approved'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-100 text-gray-800'
                      }`}>
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };
  
  export default Dashboard;