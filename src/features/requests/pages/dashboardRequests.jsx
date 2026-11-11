import React, { useState, useEffect } from 'react';
import { collection, query, getDocs } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { normalizeRequest, getRequestStatus, getRequestPriority } from '../../../utils/requestUtils';
import { useAppMetrics } from '../../../hooks/useAppMetrics';
import PageHeader from '../../../components/shared/PageHeader';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import {
  Trophy, TrendingUp, AlertTriangle, Clock, CheckCircle2,
  Users, Globe, Calendar, Target, Award, Activity
} from 'lucide-react';

const ManagementDashboard = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const { data: appMetrics } = useAppMetrics();
  const [selectedView, setSelectedView] = useState('overview');

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const CACHE_KEY = 'mgmt_dashboard_cache';
      const CACHE_DURATION = 5 * 60 * 1000;

      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < CACHE_DURATION) {
          // Convert date strings back to Date objects
          const processedData = data.map(item => ({
            ...item,
            created_date: item.created_date ? new Date(item.created_date) : null,
            assigned_date_obj: item.assigned_date_obj ? new Date(item.assigned_date_obj) : null,
            submission_date_obj: item.submission_date_obj ? new Date(item.submission_date_obj) : null
          }));
          setRequests(processedData);
          setLoading(false);
          return;
        }
      }

      const snapshot = await getDocs(query(collection(db, 'requests')));
      const data = snapshot.docs.map(d => normalizeRequest({
        id: d.id,
        ...d.data(),
        created_date: d.data().createdAt?.toDate
          ? d.data().createdAt.toDate()
          : d.data().submittedAt?.toDate
            ? d.data().submittedAt.toDate()
            : d.data().created_at
              ? new Date(d.data().created_at)
              : null,
        assigned_date_obj: d.data().assigned_date?.toDate ? d.data().assigned_date.toDate() : null,
        submission_date_obj: d.data().submission_date?.toDate ? d.data().submission_date.toDate() : null
      }));

      localStorage.setItem(CACHE_KEY, JSON.stringify({ data, timestamp: Date.now() }));
      setRequests(data);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  // ==================== INDIVIDUAL PERFORMANCE REPORT ====================
  const getIndividualPerformance = () => {
    const performanceMap = {};

    requests.forEach(req => {
      if (!req.assigned_to) return;

      if (!performanceMap[req.assigned_to]) {
        performanceMap[req.assigned_to] = {
          name: req.assigned_to.split('@')[0],
          email: req.assigned_to,
          totalAssigned: 0,
          completed: 0,
          inProgress: 0,
          onHold: 0,
          overdue: 0,
          completedOnTime: 0,
          totalCompletionDays: 0,
          completionCount: 0,
          criticalHandled: 0,
          highPriorityHandled: 0
        };
      }

      const perf = performanceMap[req.assigned_to];
      perf.totalAssigned++;

      // Status tracking
      if (req.request_status === 'Complete') {
        perf.completed++;
        
        // Calculate completion time
        if (req.created_date && req.submission_date_obj) {
          const days = Math.floor((req.submission_date_obj - req.created_date) / (1000 * 60 * 60 * 24));
          perf.totalCompletionDays += days;
          perf.completionCount++;

          // On-time delivery check
          const estimatedDays = parseInt(req.estimated_closure_days) || 0;
          if (days <= estimatedDays) {
            perf.completedOnTime++;
          }
        }
      } else if (req.request_status === 'WIP') {
        perf.inProgress++;
      } else if (req.request_status === 'On-Hold') {
        perf.onHold++;
      }

      // Overdue check
      if (req.estimated_closure_date && req.request_status !== 'Complete') {
        const dueDate = new Date(req.estimated_closure_date);
        if (dueDate < new Date()) {
          perf.overdue++;
        }
      }

      // Priority handling
      if (req.priority === 'Critical') perf.criticalHandled++;
      if (req.priority === 'High') perf.highPriorityHandled++;
    });

    // Calculate metrics
    return Object.values(performanceMap).map(perf => ({
      ...perf,
      avgCompletionDays: perf.completionCount > 0 
        ? (perf.totalCompletionDays / perf.completionCount).toFixed(1) 
        : 0,
      completionRate: ((perf.completed / perf.totalAssigned) * 100).toFixed(1),
      onTimeRate: perf.completed > 0 
        ? ((perf.completedOnTime / perf.completed) * 100).toFixed(1) 
        : 0,
      productivityScore: calculateProductivityScore(perf)
    })).sort((a, b) => b.productivityScore - a.productivityScore);
  };

  const calculateProductivityScore = (perf) => {
    // Weighted scoring system
    const completionWeight = 40;
    const speedWeight = 30;
    const onTimeWeight = 20;
    const priorityWeight = 10;

    const completionScore = (perf.completed / perf.totalAssigned) * completionWeight;
    const speedScore = perf.completionCount > 0 
      ? Math.max(0, (1 - (perf.totalCompletionDays / perf.completionCount) / 90)) * speedWeight 
      : 0;
    const onTimeScore = perf.completed > 0 
      ? (perf.completedOnTime / perf.completed) * onTimeWeight 
      : 0;
    const priorityScore = (perf.criticalHandled + perf.highPriorityHandled) / perf.totalAssigned * priorityWeight;

    return Math.round(completionScore + speedScore + onTimeScore + priorityScore);
  };

  // ==================== MARKET PERFORMANCE REPORT ====================
  const getMarketPerformance = () => {
    const marketMap = {};

    requests.forEach(req => {
      const market = req.benefiting_market || 'Unknown';

      if (!marketMap[market]) {
        marketMap[market] = {
          market,
          totalRequests: 0,
          completed: 0,
          inProgress: 0,
          critical: 0,
          high: 0,
          avgCompletionDays: 0,
          totalCompletionDays: 0,
          completionCount: 0,
          overdue: 0,
          lastMonthRequests: 0,
          thisMonthRequests: 0
        };
      }

      const mkt = marketMap[market];
      mkt.totalRequests++;

      if (req.request_status === 'Complete') {
        mkt.completed++;
        
        if (req.created_date && req.submission_date_obj) {
          const days = Math.floor((req.submission_date_obj - req.created_date) / (1000 * 60 * 60 * 24));
          mkt.totalCompletionDays += days;
          mkt.completionCount++;
        }
      } else if (req.request_status === 'WIP') {
        mkt.inProgress++;
      }

      if (req.priority === 'Critical') mkt.critical++;
      if (req.priority === 'High') mkt.high++;

      // Overdue
      if (req.estimated_closure_date && req.request_status !== 'Complete') {
        const dueDate = new Date(req.estimated_closure_date);
        if (dueDate < new Date()) mkt.overdue++;
      }

      // Monthly trend
      if (req.created_date) {
        const now = new Date();
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        if (req.created_date >= lastMonth && req.created_date < thisMonth) {
          mkt.lastMonthRequests++;
        } else if (req.created_date >= thisMonth) {
          mkt.thisMonthRequests++;
        }
      }
    });

    return Object.values(marketMap).map(mkt => ({
      ...mkt,
      avgCompletionDays: mkt.completionCount > 0 
        ? (mkt.totalCompletionDays / mkt.completionCount).toFixed(1) 
        : 0,
      completionRate: ((mkt.completed / mkt.totalRequests) * 100).toFixed(1),
      growthRate: mkt.lastMonthRequests > 0 
        ? (((mkt.thisMonthRequests - mkt.lastMonthRequests) / mkt.lastMonthRequests) * 100).toFixed(1) 
        : 0
    })).sort((a, b) => b.totalRequests - a.totalRequests);
  };

  // ==================== EXECUTIVE SUMMARY METRICS ====================
  const getExecutiveMetrics = () => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const recentRequests = requests.filter(r => 
      r.created_date && r.created_date >= thirtyDaysAgo
    );

    const completed = requests.filter(r => getRequestStatus(r) === 'Complete');
    const overdue = requests.filter(r => {
      if (!r.estimated_closure_date || getRequestStatus(r) === 'Complete') return false;
      return new Date(r.estimated_closure_date) < now;
    });

    const avgCompletionTime = completed.length > 0
      ? completed.reduce((sum, req) => {
          if (!req.created_date || !req.submission_date_obj) return sum;
          const days = Math.floor((req.submission_date_obj - req.created_date) / (1000 * 60 * 60 * 24));
          return sum + days;
        }, 0) / completed.length
      : 0;

    const critical = requests.filter(r => 
      (getRequestPriority(r) === 'Critical' || getRequestPriority(r) === 'High') && 
      getRequestStatus(r) !== 'Complete'
    );

    const totalFromMetrics = appMetrics?.requests?.total;
    const completeFromMetrics = appMetrics?.requests?.complete;

    return {
      totalRequests: totalFromMetrics ?? requests.length,
      recentRequests: recentRequests.length,
      completedRequests: completeFromMetrics ?? completed.length,
      completionRate: ((completeFromMetrics ?? completed.length) / ((totalFromMetrics ?? requests.length) || 1) * 100).toFixed(1),
      overdueRequests: overdue.length,
      criticalOpen: critical.length,
      avgCompletionDays: avgCompletionTime.toFixed(1),
      activeAssignees: new Set(requests.filter(r => r.assigned_to).map(r => r.assigned_to)).size
    };
  };

  // ==================== TREND ANALYSIS ====================
  const getTrendData = () => {
    const monthlyData = {};

    requests.forEach(req => {
      if (!req.created_date) return;
      
      // Ensure created_date is a Date object
      const createdDate = req.created_date instanceof Date 
        ? req.created_date 
        : new Date(req.created_date);
      
      // Check if date is valid
      if (isNaN(createdDate.getTime())) return;
      
      const monthKey = `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, '0')}`;
      
      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          month: monthKey,
          incoming: 0,
          completed: 0,
          critical: 0
        };
      }

      monthlyData[monthKey].incoming++;
      if (req.request_status === 'Complete') monthlyData[monthKey].completed++;
      if (req.priority === 'Critical') monthlyData[monthKey].critical++;
    });

    return Object.values(monthlyData).sort((a, b) => a.month.localeCompare(b.month)).slice(-6);
  };

  const individualPerformance = getIndividualPerformance();
  const marketPerformance = getMarketPerformance();
  const execMetrics = getExecutiveMetrics();
  const trendData = getTrendData();

  const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4'];

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading management dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Test Dashboard</h1>
        <p className="text-gray-600 mt-2">Executive insights on team performance and market trends</p>
      </div>

      {/* View Toggle */}
      <div className="mb-6 flex gap-3">
        <button
          onClick={() => setSelectedView('overview')}
          className={`px-4 py-2 rounded-md ${
            selectedView === 'overview' 
              ? 'bg-indigo-600 text-white' 
              : 'bg-white text-gray-700 border'
          }`}
        >
          Overview
        </button>
        <button
          onClick={() => setSelectedView('individual')}
          className={`px-4 py-2 rounded-md ${
            selectedView === 'individual' 
              ? 'bg-indigo-600 text-white' 
              : 'bg-white text-gray-700 border'
          }`}
        >
          Individual Performance
        </button>
        <button
          onClick={() => setSelectedView('market')}
          className={`px-4 py-2 rounded-md ${
            selectedView === 'market' 
              ? 'bg-indigo-600 text-white' 
              : 'bg-white text-gray-700 border'
          }`}
        >
          Market Performance
        </button>
      </div>

      {/* OVERVIEW VIEW */}
      {selectedView === 'overview' && (
        <>
          {/* Executive KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <StatCard
              title="Total Requests"
              value={execMetrics.totalRequests}
              subtitle={`${execMetrics.recentRequests} in last 30 days`}
              icon={Activity}
              color="#6366f1"
            />
            <StatCard
              title="Completion Rate"
              value={`${execMetrics.completionRate}%`}
              subtitle={`${execMetrics.completedRequests} completed`}
              icon={CheckCircle2}
              color="#10b981"
            />
            <StatCard
              title="At Risk"
              value={execMetrics.overdueRequests}
              subtitle="Overdue requests"
              icon={AlertTriangle}
              color="#ef4444"
            />
            <StatCard
              title="Avg Completion"
              value={`${execMetrics.avgCompletionDays}d`}
              subtitle="Average delivery time"
              icon={Clock}
              color="#f59e0b"
            />
          </div>

          {/* Trend Chart */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">6-Month Trend Analysis</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="incoming" stroke="#6366f1" name="Incoming" strokeWidth={2} />
                <Line type="monotone" dataKey="completed" stroke="#10b981" name="Completed" strokeWidth={2} />
                <Line type="monotone" dataKey="critical" stroke="#ef4444" name="Critical" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Quick Stats Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top 5 Markets */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Markets by Volume</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={marketPerformance.slice(0, 5)}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="market" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="totalRequests" fill="#6366f1" name="Total Requests" />
                  <Bar dataKey="completed" fill="#10b981" name="Completed" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Priority Distribution */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Priority Distribution</h3>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Critical', value: requests.filter(r => r.priority === 'Critical').length },
                      { name: 'High', value: requests.filter(r => r.priority === 'High').length },
                      { name: 'Medium', value: requests.filter(r => r.priority === 'Medium').length },
                      { name: 'Low', value: requests.filter(r => r.priority === 'Low').length },
                    ]}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {COLORS.map((color, index) => (
                      <Cell key={`cell-${index}`} fill={color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {/* INDIVIDUAL PERFORMANCE VIEW */}
      {selectedView === 'individual' && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="p-6 border-b">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Individual Performance Report</h2>
                <p className="text-gray-600 mt-1">Team member achievements and productivity metrics</p>
              </div>
              <button
                onClick={() => exportToCSV(individualPerformance, 'individual_performance')}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
              >
                Export CSV
              </button>
            </div>
          </div>

          {/* Performance Leaderboard */}
          <div className="p-6">
            <div className="space-y-4">
              {individualPerformance.map((person, index) => (
                <div key={person.email} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      {index < 3 && (
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          index === 0 ? 'bg-yellow-100' : index === 1 ? 'bg-gray-100' : 'bg-orange-100'
                        }`}>
                          <Trophy className={`w-6 h-6 ${
                            index === 0 ? 'text-yellow-600' : index === 1 ? 'text-gray-600' : 'text-orange-600'
                          }`} />
                        </div>
                      )}
                      <div>
                        <h3 className="font-semibold text-gray-900">{person.name}</h3>
                        <p className="text-sm text-gray-600">{person.email}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-indigo-600">{person.productivityScore}</div>
                      <div className="text-xs text-gray-500">Productivity Score</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <MetricBox label="Total Assigned" value={person.totalAssigned} />
                    <MetricBox label="Completed" value={person.completed} color="green" />
                    <MetricBox label="Completion Rate" value={`${person.completionRate}%`} />
                    <MetricBox label="On-Time Rate" value={`${person.onTimeRate}%`} />
                    <MetricBox label="In Progress" value={person.inProgress} color="yellow" />
                    <MetricBox label="Overdue" value={person.overdue} color="red" />
                    <MetricBox label="Avg Completion" value={`${person.avgCompletionDays}d`} />
                    <MetricBox label="Critical Handled" value={person.criticalHandled} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MARKET PERFORMANCE VIEW */}
      {selectedView === 'market' && (
        <div className="space-y-6">
          {/* Market Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {marketPerformance.slice(0, 3).map((market) => (
              <div key={market.market} className="bg-white rounded-lg shadow p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{market.market}</h3>
                    <p className="text-sm text-gray-600">Market Performance</p>
                  </div>
                  <Globe className="w-8 h-8 text-indigo-600" />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Total Requests:</span>
                    <span className="font-semibold">{market.totalRequests}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Completion Rate:</span>
                    <span className="font-semibold text-green-600">{market.completionRate}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Growth Rate:</span>
                    <span className={`font-semibold ${
                      parseFloat(market.growthRate) > 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {market.growthRate}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Detailed Market Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="p-6 border-b">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">Detailed Market Analysis</h2>
                <button
                  onClick={() => exportToCSV(marketPerformance, 'market_performance')}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                >
                  Export CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Market</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Requests</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Completed</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">In Progress</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Critical</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Overdue</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Completion Rate</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Avg Days</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Growth</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {marketPerformance.map((market) => (
                    <tr key={market.market} className="hover:bg-gray-50">
                      <td className="px-6 py-4 font-medium text-gray-900">{market.market}</td>
                      <td className="px-6 py-4 text-gray-600">{market.totalRequests}</td>
                      <td className="px-6 py-4 text-green-600 font-semibold">{market.completed}</td>
                      <td className="px-6 py-4 text-yellow-600">{market.inProgress}</td>
                      <td className="px-6 py-4 text-red-600 font-semibold">{market.critical}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                          market.overdue > 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
                        }`}>
                          {market.overdue}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-green-500 h-2 rounded-full"
                              style={{ width: `${market.completionRate}%` }}
                            />
                          </div>
                          <span className="text-sm font-semibold">{market.completionRate}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-600">{market.avgCompletionDays}d</td>
                      <td className="px-6 py-4">
                        <span className={`flex items-center gap-1 ${
                          parseFloat(market.growthRate) > 0 ? 'text-green-600' : 'text-red-600'
                        }`}>
                          <TrendingUp className="w-4 h-4" />
                          {market.growthRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Helper Components
const StatCard = ({ title, value, subtitle, color }) => (
  <div className="bg-white rounded-lg shadow p-6 border-l-4" style={{ borderLeftColor: color }}>
    <div className="flex items-start justify-between">
      <div>
        <p className="text-sm font-medium text-gray-600">{title}</p>
        <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
        {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
      </div>
      <div className="p-3 rounded-full" style={{ backgroundColor: `${color}20` }}>
        {/* <Icon className="w-6 h-6" style={{ color }} /> */}
      </div>
    </div>
  </div>
);

const MetricBox = ({ label, value, color }) => {
  const colors = {
    green: 'bg-green-50 text-green-700',
    yellow: 'bg-yellow-50 text-yellow-700',
    red: 'bg-red-50 text-red-700',
  };
  
  return (
    <div className={`p-3 rounded ${colors[color] || 'bg-gray-50 text-gray-700'}`}>
      <div className="text-xs text-gray-600">{label}</div>
      <div className="text-lg font-bold mt-1">{value}</div>
    </div>
  );
};

const exportToCSV = (data, filename) => {
  const headers = Object.keys(data[0]).join(',');
  const rows = data.map(row => 
    Object.values(row).map(val => 
      typeof val === 'string' && val.includes(',') ? `"${val}"` : val
    ).join(',')
  ).join('\n');
  
  const csv = `${headers}\n${rows}`;
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
};

export default ManagementDashboard;