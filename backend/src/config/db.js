const path = require('path');
const { getDatabase } = require(path.resolve(__dirname, '../../../database/db.js'));

module.exports = {
  getDatabase,
};
