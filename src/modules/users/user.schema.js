const { z } = require('zod');

const updateRoleSchema = z.object({
  role: z.enum(['admin', 'seller', 'customer'], {
    errorMap: () => ({ message: "Role must be one of: 'admin', 'seller', or 'customer'" }),
  }),
});

module.exports = {
  updateRoleSchema,
};
